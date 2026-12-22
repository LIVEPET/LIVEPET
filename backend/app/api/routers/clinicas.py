from datetime import date as date_type, datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session
from app.api.deps import get_current_clinic, oauth2_scheme
from app.clinica import mensagens, regras, servico
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    get_client_ip,
    get_password_hash,
    login_account_limiter,
    login_rate_limiter,
    password_change_limiter,
    register_rate_limiter,
    verify_password,
    vinculo_limiter,
)
from app.models.clinic import Clinic
from app.models.clinic_appointment import ClinicAppointment
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.medical_record import MedicalRecord
from app.models.pet import Pet
from app.models.vaccine import Vaccine
from app.models.veterinario import Veterinario
from app.schemas.clinic import (
    CadastroCorrecao,
    ClinicCreate,
    ClinicLogin,
    ClinicPublicResponse,
    ClinicResponse,
    ClinicToken,
    ClinicUpdate,
)
from app.schemas.clinic_appointment import (
    APPOINTMENT_STATUSES,
    ClinicAppointmentConclusion,
    ClinicAppointmentCreate,
    ClinicAppointmentResponse,
    ClinicAppointmentStatusUpdate,
    ClinicAppointmentUpdate,
    ClinicPatientUpdate,
    PatientDetailsResponse,
    RegisteredPatientResponse,
)
from app.schemas.clinic_link import (
    ClinicPetLinkCreate,
    ClinicPetLinkResponse,
)
from app.schemas.veterinario import (
    VeterinarioCreate,
    VeterinarioPublicResponse,
    VeterinarioResponse,
    VeterinarioUpdate,
)


def _trava_da_conferencia(
    request: Request,
    db: Session = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme),
):
    """Vale para toda rota deste arquivo: só entra quem já foi conferido.

    Rota nova nasce travada. Para abrir uma, é preciso pôr em _SEM_TRAVA, no fim do arquivo.
    """
    if request.scope.get("endpoint") in _SEM_TRAVA:
        return
    if not servico.aprovada(get_current_clinic(db=db, token=token)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="O painel é liberado depois que o cadastro for conferido.",
        )


router = APIRouter(tags=["Clínicas"], dependencies=[Depends(_trava_da_conferencia)])


def _registered_pet(db, pet_id, clinic_id=None):
    """Com clinic_id, pet sem vínculo aprovado e pet inexistente respondem igual (404, mesma mensagem)."""
    if clinic_id is not None:
        return _linked_pet(db, clinic_id, pet_id)
    pet = db.get(Pet, pet_id)
    if not pet:
        raise HTTPException(status_code=404, detail="Pet não encontrado.")
    return pet


def _approved_link(db, clinic_id, pet_id):
    return db.query(ClinicPetLinkRequest).filter_by(
        clinic_id=clinic_id, pet_id=pet_id, status="aprovado"
    ).first() is not None


def _linked_pet(db, clinic_id, pet_id):
    """Para leitura: pet inexistente e pet sem vínculo respondem igual."""
    pet = db.get(Pet, pet_id)
    if not pet or not _approved_link(db, clinic_id, pet_id):
        raise HTTPException(status_code=404, detail="Pet não encontrado.")
    return pet


ESPERA_NOVO_PEDIDO = timedelta(days=7)


def _agora_utc():
    return datetime.now(timezone.utc)


def _ativos(query):
    """Atendimentos não arquivados. Toda leitura da clínica passa por aqui."""
    return query.filter(ClinicAppointment.arquivado_em.is_(None))


def _pets_vinculados(db, clinic_id, pet_ids):
    """Dos pet_ids dados, os que a clínica ainda pode ver (vínculo aprovado agora)."""
    ids = {i for i in pet_ids if i}
    if not ids:
        return set()
    linhas = db.query(ClinicPetLinkRequest.pet_id).filter(
        ClinicPetLinkRequest.clinic_id == clinic_id,
        ClinicPetLinkRequest.status == "aprovado",
        ClinicPetLinkRequest.pet_id.in_(ids),
    ).distinct().all()
    return {linha[0] for linha in linhas}


def _respostas_de_atendimento(db, clinic_id, atendimentos):
    """O atendimento guarda o que a clínica registrou; o elo com o pet só aparece com vínculo aprovado."""
    vinculados = _pets_vinculados(db, clinic_id, [a.pet_id for a in atendimentos])
    respostas = []
    for a in atendimentos:
        resposta = ClinicAppointmentResponse.model_validate(a)
        if a.pet_id and a.pet_id not in vinculados:
            resposta = resposta.model_copy(update={"pet_id": None})
        respostas.append(resposta)
    return respostas


def _resposta_de_atendimento(db, clinic_id, atendimento):
    return _respostas_de_atendimento(db, clinic_id, [atendimento])[0]


def _atendimento_editavel(db, clinic_id, appointment_id):
    """Atendimento da própria clínica e não arquivado; arquivado só volta a ser editável depois de restaurado."""
    atendimento = db.query(ClinicAppointment).filter_by(id=appointment_id, clinic_id=clinic_id).first()
    if not atendimento:
        raise HTTPException(status_code=404, detail="Atendimento não encontrado.")
    if atendimento.arquivado_em is not None:
        raise HTTPException(
            status_code=409,
            detail="Este atendimento está arquivado. Restaure para poder alterar.",
        )
    return atendimento


def _chave_da_ficha(atendimento):
    return (atendimento.pet_name or "").strip().lower(), (atendimento.tutor or "").strip().lower()


def _atendimentos_do_paciente(db, clinic_id, alvo, arquivados):
    """Os atendimentos da mesma ficha do alvo.

    Com pet_id, a ficha é o pet. Nome do pet + nome do tutor só valem para ficha sem pet_id,
    e nunca pegam atendimento que já tem pet_id.
    """
    consulta = db.query(ClinicAppointment).filter(ClinicAppointment.clinic_id == clinic_id)
    if arquivados:
        consulta = consulta.filter(
            ClinicAppointment.arquivado_em.isnot(None),
            ClinicAppointment.arquivado_em == alvo.arquivado_em,
        )
    else:
        consulta = _ativos(consulta)
    if alvo.pet_id:
        return consulta.filter(ClinicAppointment.pet_id == alvo.pet_id).all()
    chave = _chave_da_ficha(alvo)
    return [a for a in consulta.filter(ClinicAppointment.pet_id.is_(None)).all() if _chave_da_ficha(a) == chave]


def _encerrar_pedidos(db, clinic_id, filtro):
    """Ao arquivar o paciente: pedido pendente vira "cancelado"; aprovado vira "encerrado_clinica".

    O status próprio registra que foi a clínica que encerrou: não gera a espera para pedir de novo.
    """
    base = db.query(ClinicPetLinkRequest).filter(ClinicPetLinkRequest.clinic_id == clinic_id, filtro)
    base.filter(ClinicPetLinkRequest.status == "pendente").update(
        {ClinicPetLinkRequest.status: "cancelado"}, synchronize_session=False
    )
    base.filter(ClinicPetLinkRequest.status == "aprovado").update(
        {ClinicPetLinkRequest.status: "encerrado_clinica"}, synchronize_session=False
    )


def _resposta_do_pedido(clinic, pedido):
    """Fora de "aprovado" (pendente, recusado ou já encerrado) a clínica vê só nome e espécie do pet."""
    pet = pedido.pet
    dados = dict(
        id=pedido.id,
        clinic_id=clinic.id,
        clinic_name=clinic.nome,
        pet_name=pet.nome if pet else "Pet",
        pet_species=pet.especie if pet else None,
        local_patient_id=pedido.local_patient_id,
        status=pedido.status,
        mensagem=pedido.mensagem,
        criado_em=pedido.criado_em,
        atualizado_em=pedido.atualizado_em,
    )
    if pedido.status == "aprovado" and pet:
        dados.update(
            pet_id=pet.id,
            pet_breed=pet.raca,
            pet_photo=pet.foto_url,
            tutor_name=pet.tutor.nome if pet.tutor else "Tutor",
        )
    return ClinicPetLinkResponse(**dados)



@router.post(
    "/register",
    response_model=ClinicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastrar nova clínica veterinária",
    response_description="Clínica veterinária cadastrada com sucesso",
    responses={
        201: {
            "description": "Clínica criada e registrada com sucesso no banco de dados.",
        },
        400: {
            "description": "E-mail já cadastrado no sistema ou inconsistência nos dados.",
            "content": {
                "application/json": {
                    "example": {"detail": "Já existe uma clínica cadastrada com este e-mail."}
                }
            },
        },
        422: {
            "description": "Erro de validação nos campos informados (ex: senha sem caracteres alfanuméricos ou e-mail inválido).",
        },
        429: {
            "description": "Limite de tentativas de cadastro excedido por IP (Rate Limiting).",
            "content": {
                "application/json": {
                    "example": {"detail": "Muitas tentativas de cadastro. Por favor, aguarde alguns minutos."}
                }
            },
        },
    },
)
def register_clinic(
    request: Request,
    clinic_in: ClinicCreate,
    background: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """
    **Cadastra uma nova clínica veterinária ou consultório parceiro no sistema (Issue #59).**

    ### Regras de Negócio e Validações:
    * **Nome da Clínica:** Obrigatório, com no mínimo 2 e no máximo 150 caracteres.
    * **E-mail:** Obrigatório, único em todo o sistema e em formato válido.
    * **Senha:** Mínimo de 6 caracteres, devendo conter obrigatoriamente letras e números. É criptografada com hash seguro `bcrypt` antes de ser persistida.
    * **CRMV e CNPJ:** Opcionais, permitindo identificação profissional do responsável técnico.
    * **Telefone e WhatsApp:** Contatos oficiais para agendamentos e suporte aos tutores.
    * **Segurança:** Protegido por rate limiting por endereço IP contra abusos automatizados.
    """
    client_ip = get_client_ip(request)
    if not register_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de cadastro. Por favor, aguarde alguns minutos.",
        )

    existing = db.query(Clinic).filter(Clinic.email == clinic_in.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Já existe uma clínica cadastrada com este e-mail.",
        )

    campos = servico.preparar_cadastro(clinic_in)
    clinic = Clinic(
        nome=campos["nome"],
        email=clinic_in.email.lower(),
        senha_hash=get_password_hash(clinic_in.senha),
        crmv=campos["crmv"],
        cnpj=campos["cnpj"],
        telefone=campos["telefone"],
        whatsapp=clinic_in.whatsapp,
        endereco=clinic_in.endereco,
        sobre=clinic_in.sobre,
        foto_url=clinic_in.foto_url,
    )
    try:
        db.add(clinic)
        servico.registrar(db, clinic, campos)
        db.commit()
        db.refresh(clinic)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Erro ao cadastrar clínica. Verifique os dados fornecidos.",
        )
    servico.expurgar_recusados(db)
    servico.depois_do_envio(background, db, clinic)
    return clinic


@router.post(
    "/login",
    response_model=ClinicToken,
    summary="Autenticar clínica veterinária e obter token JWT",
    response_description="Autenticação bem-sucedida com emissão do token JWT Bearer",
    responses={
        200: {
            "description": "Login realizado com sucesso. Retorna o token JWT e dados cadastrais da clínica.",
        },
        401: {
            "description": "Credenciais incorretas (e-mail não encontrado ou senha divergente).",
            "content": {
                "application/json": {
                    "example": {"detail": "E-mail ou senha incorretos."}
                }
            },
        },
        429: {
            "description": "Muitas tentativas de login consecutivas (Proteção contra força bruta).",
            "content": {
                "application/json": {
                    "example": {"detail": "Muitas tentativas de login consecutivas. Por favor, aguarde um minuto."}
                }
            },
        },
    },
)
def login_clinic(
    request: Request,
    login_data: ClinicLogin,
    db: Session = Depends(get_db),
):
    """
    **Autentica a clínica veterinária parceira e gera o Bearer token JWT (Issue #59).**

    O token emitido possui a claim `role: "clinic"` e deve ser incluído no cabeçalho
    `Authorization: Bearer <access_token>` para acessar as rotas protegidas da clínica.
    """
    client_ip = get_client_ip(request)
    if not login_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas de login consecutivas. Por favor, aguarde um minuto.",
        )

    account_key = f"clinica:{login_data.email.lower()}"
    if not login_account_limiter.is_allowed(account_key):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas para esta conta. Por favor, aguarde alguns minutos.",
        )

    clinic = db.query(Clinic).filter(Clinic.email == login_data.email.lower()).first()
    if not clinic or not verify_password(login_data.senha, clinic.senha_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha incorretos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    login_account_limiter.reset(account_key)
    token = create_access_token(
        subject=clinic.id,
        role="clinic",
        extra={"sv": int(clinic.sessao_versao or 0)},
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "clinica": clinic,
    }


@router.get(
    "/me",
    response_model=ClinicResponse,
    summary="Consultar dados da clínica autenticada",
    response_description="Dados cadastrais completos da clínica logada",
    responses={
        200: {"description": "Dados da clínica retornados com sucesso."},
        401: {"description": "Token JWT ausente, expirado ou inválido."},
        403: {"description": "Acesso negado (ex: token de tutor utilizado em rota restrita de clínica)."},
    },
)
def get_current_clinic_profile(
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    **Consulta os dados cadastrais da clínica veterinária autenticada na sessão atual (Issue #59).**

    Requer envio do Bearer token da clínica no cabeçalho `Authorization`.
    """
    return current_clinic


@router.get(
    "/perfil",
    response_model=ClinicResponse,
    summary="Consultar perfil da clínica autenticada",
    response_description="Alias para consulta do perfil cadastral",
    responses={
        200: {"description": "Perfil da clínica retornado com sucesso."},
        401: {"description": "Token JWT ausente ou inválido."},
    },
)
def get_clinic_profile_alias(
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Alias conveniente para consulta do perfil da clínica autenticada.
    """
    return current_clinic


@router.put(
    "/perfil",
    response_model=ClinicResponse,
    summary="Atualizar dados cadastrais e perfil da clínica autenticada",
    response_description="Perfil da clínica atualizado com sucesso",
    responses={
        200: {"description": "Informações cadastrais atualizadas com sucesso."},
        400: {"description": "Senha atual ausente ou incorreta, novo e-mail já em uso por outra clínica ou dados inválidos."},
        429: {"description": "Muitas tentativas com a senha atual."},
        401: {"description": "Token JWT ausente ou inválido."},
        422: {"description": "Erro de validação dos campos submetidos."},
    },
)
def update_clinic_profile(
    update_data: ClinicUpdate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    **Atualiza as informações cadastrais e de perfil da clínica autenticada (Issue #59).**

    Permite alteração de nome, telefone, WhatsApp, CRMV, CNPJ, endereço, texto sobre,
    logotipo/foto e senha de acesso. Apenas os campos enviados serão atualizados.
    Para alterar o e-mail ou a senha é preciso informar a senha atual (`senha_atual`).
    Ao alterar o e-mail ou a senha, as sessões abertas antes da troca são encerradas.
    """
    muda_email = bool(update_data.email) and update_data.email.lower() != current_clinic.email.lower()
    muda_senha = bool(update_data.senha)
    if muda_email or muda_senha:
        if not update_data.senha_atual:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Informe a senha atual para alterar o e-mail ou a senha.",
            )
        limit_key = f"clinica-senha:{current_clinic.id}"
        if not password_change_limiter.is_allowed(limit_key):
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas tentativas. Por favor, aguarde alguns minutos.",
            )
        if not verify_password(update_data.senha_atual, current_clinic.senha_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Senha atual incorreta.",
            )
        password_change_limiter.reset(limit_key)

    if muda_email:
        existing = db.query(Clinic).filter(Clinic.email == update_data.email.lower()).first()
        if existing and existing.id != current_clinic.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Este e-mail já está em uso por outra clínica.",
            )
        current_clinic.email = update_data.email.lower()
        # Trocar o e-mail também encerra as sessões abertas antes da troca.
        current_clinic.sessao_versao = int(current_clinic.sessao_versao or 0) + 1

    if update_data.nome is not None:
        current_clinic.nome = update_data.nome
    servico.anotar_mudanca(current_clinic, update_data)  # antes de trocar CRMV e CNPJ
    if update_data.crmv is not None:
        current_clinic.crmv = update_data.crmv
    if update_data.cnpj is not None:
        current_clinic.cnpj = update_data.cnpj
    if update_data.telefone is not None:
        current_clinic.telefone = update_data.telefone
    if update_data.whatsapp is not None:
        current_clinic.whatsapp = update_data.whatsapp
    if update_data.endereco is not None:
        current_clinic.endereco = update_data.endereco
    if update_data.sobre is not None:
        current_clinic.sobre = update_data.sobre
    if update_data.foto_url is not None:
        current_clinic.foto_url = update_data.foto_url
    if update_data.servicos is not None:
        current_clinic.servicos = update_data.servicos
    if update_data.horarios is not None:
        current_clinic.horarios = update_data.horarios
    if update_data.equipe is not None:
        current_clinic.equipe = update_data.equipe
    if muda_senha:
        current_clinic.senha_hash = get_password_hash(update_data.senha)
        if not muda_email:
            current_clinic.sessao_versao = int(current_clinic.sessao_versao or 0) + 1

    db.commit()
    db.refresh(current_clinic)
    return current_clinic


@router.get(
    "/especies",
    response_model=List[str],
    summary="Listar espécies de pets sincronizadas com o banco de dados",
    response_description="Lista ordenada e deduplicada de espécies cadastradas",
)
def get_clinic_species(db: Session = Depends(get_db)):
    """
    Retorna as espécies de pets disponíveis, mesclando as espécies já cadastradas
    na tabela de Pets com a base padrão recomendada pelo LivePet (Cão, Gato, Ave, etc.).
    """
    default_species = ["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"]
    db_species_raw = [
        s[0].strip()
        for s in db.query(Pet.especie).distinct().filter(Pet.especie.isnot(None)).all()
        if s[0] and s[0].strip()
    ]
    # Mapeia/unifica "Cachorro" para "Cão" se desejado, preservando ambos se existirem
    species_set = set(default_species)
    for sp in db_species_raw:
        species_set.add(sp)

    # Ordena mantendo "Cão" e "Gato" no topo
    priority = ["Cão", "Cachorro", "Gato"]
    top = [sp for sp in priority if sp in species_set]
    remaining = sorted(list(species_set - set(top)))
    return top + remaining


@router.get("/agendamentos", response_model=List[ClinicAppointmentResponse])
@router.get(
    "/atendimentos",
    response_model=List[ClinicAppointmentResponse],
    summary="Listar atendimentos da clínica autenticada",
    response_description="Lista de atendimentos ordenados por data e horário",
)
def list_clinic_appointments(
    data: Optional[date_type] = Query(None, description="Filtrar por data no formato YYYY-MM-DD"),
    status: Optional[str] = Query(None, description="Filtrar por status do atendimento"),
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Consulta os agendamentos cadastrados para a clínica autenticada.
    Permite filtrar por data e status.
    """
    query = db.query(ClinicAppointment).filter(ClinicAppointment.clinic_id == current_clinic.id)
    if data:
        query = query.filter(ClinicAppointment.date == data.isoformat())
    if status and status != "Todos":
        if status not in APPOINTMENT_STATUSES:
            raise HTTPException(status_code=422, detail="Status de atendimento inválido.")
        query = query.filter(ClinicAppointment.status == status)

    query = _ativos(query)
    atendimentos = query.order_by(ClinicAppointment.date.asc(), ClinicAppointment.time.asc()).all()
    return _respostas_de_atendimento(db, current_clinic.id, atendimentos)


@router.get(
    "/agendamentos/arquivados",
    response_model=List[ClinicAppointmentResponse],
    summary="Listar atendimentos arquivados da clínica autenticada",
)
def list_archived_appointments(
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """Os atendimentos que a própria clínica arquivou, do mais recente para o mais antigo."""
    atendimentos = (
        db.query(ClinicAppointment)
        .filter(
            ClinicAppointment.clinic_id == current_clinic.id,
            ClinicAppointment.arquivado_em.isnot(None),
        )
        .order_by(ClinicAppointment.arquivado_em.desc(), ClinicAppointment.id.desc())
        .all()
    )
    return _respostas_de_atendimento(db, current_clinic.id, atendimentos)


@router.post(
    "/agendamentos/{appointment_id}/restaurar",
    response_model=ClinicAppointmentResponse,
    summary="Restaurar um atendimento arquivado",
)
def restore_clinic_appointment(
    appointment_id: int,
    paciente: bool = Query(
        False,
        description="Restaura junto os atendimentos da mesma ficha arquivados na mesma hora. O vínculo encerrado não volta.",
    ),
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """Só a própria clínica restaura. Restaurar não devolve vínculo com o tutor: é preciso um novo pedido."""
    alvo = db.query(ClinicAppointment).filter_by(id=appointment_id, clinic_id=current_clinic.id).first()
    if not alvo:
        raise HTTPException(status_code=404, detail="Atendimento não encontrado.")
    if alvo.arquivado_em is None:
        raise HTTPException(status_code=409, detail="Este atendimento não está arquivado.")
    outros = []
    if paciente:
        outros = [
            a.id for a in _atendimentos_do_paciente(db, current_clinic.id, alvo, arquivados=True)
            if a.id != alvo.id
        ]
    # A condição vai junto na gravação: dois cliques ao mesmo tempo restauram uma vez só.
    restaurado = (
        db.query(ClinicAppointment)
        .filter(
            ClinicAppointment.id == alvo.id,
            ClinicAppointment.clinic_id == current_clinic.id,
            ClinicAppointment.arquivado_em.isnot(None),
        )
        .update({ClinicAppointment.arquivado_em: None}, synchronize_session=False)
    )
    if not restaurado:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este atendimento já foi restaurado.")
    if outros:
        db.query(ClinicAppointment).filter(
            ClinicAppointment.id.in_(outros),
            ClinicAppointment.clinic_id == current_clinic.id,
            ClinicAppointment.arquivado_em.isnot(None),
        ).update({ClinicAppointment.arquivado_em: None}, synchronize_session=False)
    db.commit()
    db.refresh(alvo)
    return _resposta_de_atendimento(db, current_clinic.id, alvo)


@router.post("/agendamentos", response_model=ClinicAppointmentResponse, status_code=201)
@router.post(
    "/atendimentos",
    response_model=ClinicAppointmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastrar novo atendimento / agendamento",
    response_description="Atendimento cadastrado com sucesso",
)
def create_clinic_appointment(
    appointment_in: ClinicAppointmentCreate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Registra um novo atendimento para a clínica autenticada.
    Se a data não for informada, utiliza a data corrente (hoje).
    """
    appointment_date = appointment_in.date or date_type.today().isoformat()
    if appointment_in.pet_id is not None:
        _registered_pet(db, appointment_in.pet_id, current_clinic.id)
    appointment = ClinicAppointment(
        clinic_id=current_clinic.id,
        pet_name=appointment_in.pet_name.strip(),
        species=appointment_in.species.strip(),
        breed=appointment_in.breed.strip() if appointment_in.breed else "—",
        tutor=appointment_in.tutor.strip(),
        phone=appointment_in.phone.strip(),
        service=appointment_in.service.strip(),
        vet=appointment_in.vet.strip() if appointment_in.vet else "Equipe da clínica",
        date=appointment_date,
        time=appointment_in.time.strip(),
        status=appointment_in.status.strip() if appointment_in.status else "Confirmado",
        notes=appointment_in.notes.strip() if appointment_in.notes else None,
    )
    for field in ("pet_id", "queixa_principal", "temperatura", "peso", "frequencia_cardiaca",
                  "frequencia_respiratoria", "mucosas", "diagnostico", "prescricao",
                  "vacina_aplicada", "vacina_lote", "vacina_proxima_dose"):
        setattr(appointment, field, getattr(appointment_in, field))
    db.add(appointment)
    db.commit()
    db.refresh(appointment)
    return _resposta_de_atendimento(db, current_clinic.id, appointment)


@router.put("/agendamentos/{appointment_id}", response_model=ClinicAppointmentResponse)
@router.put("/atendimentos/{appointment_id}", response_model=ClinicAppointmentResponse)
def update_clinic_appointment(
    appointment_id: int,
    update: ClinicAppointmentUpdate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    appointment = _atendimento_editavel(db, current_clinic.id, appointment_id)
    # Trocar para outro pet exige vínculo aprovado. Repetir o pet que o atendimento já tem não exige:
    # é só a clínica editando o que ela mesma registrou.
    if update.pet_id is not None and update.pet_id != appointment.pet_id:
        _registered_pet(db, update.pet_id, current_clinic.id)
    sem_vinculo = bool(appointment.pet_id) and not _approved_link(db, current_clinic.id, appointment.pet_id)
    for field, value in update.model_dump(exclude_unset=True).items():
        if field == "date" and value is None:
            raise HTTPException(status_code=422, detail="Data não pode ser nula.")
        if field == "pet_id" and value is None and sem_vinculo:
            continue  # a resposta esconde o pet_id sem vínculo; devolvê-lo vazio não apaga o elo guardado
        setattr(appointment, field, value)
    db.commit()
    db.refresh(appointment)
    return _resposta_de_atendimento(db, current_clinic.id, appointment)


@router.patch("/agendamentos/{appointment_id}/status", response_model=ClinicAppointmentResponse)
@router.patch(
    "/atendimentos/{appointment_id}/status",
    response_model=ClinicAppointmentResponse,
    summary="Atualizar status do atendimento",
)
def update_appointment_status(
    appointment_id: int,
    status_update: ClinicAppointmentStatusUpdate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Atualiza o status de um atendimento da clínica (ex.: 'Em atendimento', 'Concluído', 'Cancelado').
    """
    appointment = _atendimento_editavel(db, current_clinic.id, appointment_id)

    appointment.status = status_update.status
    db.commit()
    db.refresh(appointment)
    return _resposta_de_atendimento(db, current_clinic.id, appointment)


@router.delete("/agendamentos/{appointment_id}", status_code=204)
@router.delete(
    "/atendimentos/{appointment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Arquivar atendimento da clínica",
)
def delete_clinic_appointment(
    appointment_id: int,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Arquiva um atendimento da clínica autenticada: ele sai da agenda e das listas, mas nada é apagado.
    Para ver ou restaurar, use a lista de arquivados.
    """
    arquivados = (
        db.query(ClinicAppointment)
        .filter(
            ClinicAppointment.id == appointment_id,
            ClinicAppointment.clinic_id == current_clinic.id,
            ClinicAppointment.arquivado_em.is_(None),
        )
        .update({ClinicAppointment.arquivado_em: _agora_utc()}, synchronize_session=False)
    )
    if not arquivados:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Atendimento não encontrado.",
        )

    db.commit()
    return None


@router.get(
    "/pacientes",
    summary="Listar pacientes únicos atendidos pela clínica",
    response_description="Lista de pacientes com histórico e dados cadastrais",
)
def list_clinic_patients(
    cadastrados: bool = Query(False, description="Pets oficiais com vínculo aprovado, inclusive sem atendimento"),
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Retorna a lista de pacientes únicos atendidos pela clínica com base nos atendimentos registrados,
    sincronizando dados e fotos de pets oficiais quando vinculados.
    """
    if cadastrados:
        aprovados = db.query(ClinicPetLinkRequest.pet_id).filter_by(clinic_id=current_clinic.id, status="aprovado")
        pets = db.query(Pet).filter(Pet.id.in_(aprovados)).order_by(Pet.nome, Pet.id).all()
        return [RegisteredPatientResponse.model_validate(pet) for pet in pets]
    appointments = (
        _ativos(db.query(ClinicAppointment).filter(ClinicAppointment.clinic_id == current_clinic.id))
        .order_by(ClinicAppointment.date.desc(), ClinicAppointment.time.desc())
        .all()
    )
    vinculados = _pets_vinculados(db, current_clinic.id, [a.pet_id for a in appointments])
    seen = {}
    patients = []
    for a in appointments:
        key = ("pet", a.pet_id) if a.pet_id else (a.pet_name.strip().lower(), a.tutor.strip().lower())
        if key not in seen:
            seen[key] = len(patients)

            # Os dados atuais do pet só aparecem com o vínculo aprovado agora e o atendimento já ligado ao pet.
            # Sem vínculo, vale só o que a clínica registrou no atendimento.
            official_pet = None
            if a.pet_id and a.pet_id in vinculados:
                official_pet = db.query(Pet).filter(Pet.id == a.pet_id).first()

            pet_photo = official_pet.foto_url if official_pet else None
            pet_weight = f"{official_pet.peso} kg" if (official_pet and official_pet.peso) else (f"{a.peso} kg" if a.peso else "—")
            vaccines_ok = len(official_pet.vaccines) > 0 if official_pet else (True if a.vacina_aplicada else None)

            patients.append({
                "id": str(a.id),
                "linked_pet_id": official_pet.id if official_pet else None,
                "name": official_pet.nome if official_pet else a.pet_name,
                "species": official_pet.especie if official_pet else a.species,
                "breed": (official_pet.raca if official_pet else None) or a.breed or "—",
                "age": "—",
                "weight": pet_weight,
                "tutor": official_pet.tutor.nome if (official_pet and official_pet.tutor) else a.tutor,
                "phone": a.phone or "—",
                "photo": pet_photo,
                "alerts": [],
                "vaccinesUpToDate": vaccines_ok,
                "lastVisit": f"{a.date} · {a.time}",
                "history": [
                    {
                        "date": a.date,
                        "type": a.service,
                        "vet": a.vet,
                        "summary": a.notes or (f"Diagnóstico: {a.diagnostico}" if a.diagnostico else f"Atendimento {a.status.lower()}"),
                    }
                ],
            })
        else:
            patients[seen[key]]["history"].append({
                "date": a.date, "type": a.service, "vet": a.vet,
                "summary": a.notes or a.diagnostico or f"Atendimento {a.status.lower()}",
            })
    return patients


@router.get("/pacientes/{pet_id}", response_model=PatientDetailsResponse)
def get_registered_patient(
    pet_id: int,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    pet = _linked_pet(db, current_clinic.id, pet_id)
    result = RegisteredPatientResponse.model_validate(pet).model_dump()
    result["medical_records"] = pet.medical_records
    return result


@router.get("/pacientes/{pet_id}/atendimentos", response_model=List[ClinicAppointmentResponse])
def get_patient_appointments(
    pet_id: int,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    _linked_pet(db, current_clinic.id, pet_id)
    atendimentos = _ativos(db.query(ClinicAppointment).filter_by(
        pet_id=pet_id, clinic_id=current_clinic.id
    )).order_by(ClinicAppointment.date.desc(), ClinicAppointment.time.desc(), ClinicAppointment.id.desc()).all()
    return _respostas_de_atendimento(db, current_clinic.id, atendimentos)


@router.post("/pacientes/{pet_id}/atendimentos", response_model=ClinicAppointmentResponse, status_code=201)
def create_patient_appointment(
    pet_id: int,
    appointment: ClinicAppointmentCreate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    if appointment.pet_id is not None and appointment.pet_id != pet_id:
        raise HTTPException(status_code=422, detail="Pet do corpo difere do paciente da URL.")
    return create_clinic_appointment(appointment.model_copy(update={"pet_id": pet_id}), current_clinic, db)


@router.put(
    "/pacientes/{patient_id}",
    summary="Atualizar dados cadastrais do paciente e tutor",
)
def update_clinic_patient(
    patient_id: str,
    patient_update: ClinicPatientUpdate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Atualiza os dados de identificação do paciente e do tutor nos registros da clínica.
    """
    query = _ativos(db.query(ClinicAppointment).filter(ClinicAppointment.clinic_id == current_clinic.id))
    target = query.filter(ClinicAppointment.id == int(patient_id)).first() if patient_id.isdigit() else None
    if target is None and patient_id.isdigit() and db.query(ClinicAppointment.id).filter(
        ClinicAppointment.id == int(patient_id),
        ClinicAppointment.clinic_id == current_clinic.id,
        ClinicAppointment.arquivado_em.isnot(None),
    ).first():
        raise HTTPException(status_code=409, detail="Este paciente está arquivado. Restaure para poder alterar.")

    if target:
        pet_name_match = target.pet_name
        tutor_match = target.tutor
    else:
        target = query.first()
        pet_name_match = None
        tutor_match = None

    appointments_to_update = []
    if pet_name_match and tutor_match:
        appointments_to_update = query.filter(
            ClinicAppointment.pet_name == pet_name_match,
            ClinicAppointment.tutor == tutor_match,
        ).all()
    elif target:
        appointments_to_update = [target]

    for a in appointments_to_update:
        if patient_update.name:
            a.pet_name = patient_update.name
        if patient_update.species:
            a.species = patient_update.species
        if patient_update.breed is not None:
            a.breed = patient_update.breed
        if patient_update.tutor:
            a.tutor = patient_update.tutor
        if patient_update.phone:
            a.phone = patient_update.phone

    db.commit()

    return {
        "id": patient_id,
        "name": patient_update.name or (target.pet_name if target else ""),
        "species": patient_update.species or (target.species if target else ""),
        "breed": patient_update.breed or (target.breed if target else "—"),
        "age": patient_update.age or "—",
        "weight": patient_update.weight or "—",
        "tutor": patient_update.tutor or (target.tutor if target else ""),
        "phone": patient_update.phone or (target.phone if target else "—"),
        "alerts": patient_update.alerts or [],
    }


@router.delete(
    "/pacientes/{patient_id}",
    summary="Arquivar paciente e o histórico dele na clínica",
)
def delete_clinic_patient(
    patient_id: str,
    pet: bool = Query(
        False,
        description=(
            "Falso (padrão): o número é o de um atendimento da ficha local da própria clínica. "
            "Verdadeiro: o número é o do pet cadastrado (pet_id) com vínculo aprovado."
        ),
    ),
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Arquiva os atendimentos da ficha do paciente; nada é apagado e dá para restaurar.
    O vínculo com o tutor termina: pedido pendente vira "cancelado" e aprovado vira "encerrado_clinica".
    Restaurar o atendimento não devolve o vínculo. Não mexe na conta do tutor nem nos dados dele.

    O número nunca é adivinhado: sem `pet=true` ele é de um atendimento ativo da própria clínica;
    com `pet=true` ele é o do pet cadastrado e a clínica precisa ter o vínculo aprovado. Número que
    não é da clínica responde 404 e nada é arquivado.
    """
    nao_achou = HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paciente não encontrado.")
    if not patient_id.isdigit():
        raise nao_achou
    numero = int(patient_id)

    if pet:
        _linked_pet(db, current_clinic.id, numero)
        ids = [
            a.id for a in _ativos(db.query(ClinicAppointment)).filter(
                ClinicAppointment.clinic_id == current_clinic.id,
                ClinicAppointment.pet_id == numero,
            ).all()
        ]
        alvo = None
    else:
        alvo = _ativos(db.query(ClinicAppointment)).filter(
            ClinicAppointment.id == numero,
            ClinicAppointment.clinic_id == current_clinic.id,
        ).first()
        if not alvo:
            raise nao_achou
        ids = [a.id for a in _atendimentos_do_paciente(db, current_clinic.id, alvo, arquivados=False)]

    arquivados = (
        db.query(ClinicAppointment)
        .filter(
            ClinicAppointment.id.in_(ids),
            ClinicAppointment.clinic_id == current_clinic.id,
            ClinicAppointment.arquivado_em.is_(None),
        )
        .update({ClinicAppointment.arquivado_em: _agora_utc()}, synchronize_session=False)
    )
    if pet:
        _encerrar_pedidos(db, current_clinic.id, ClinicPetLinkRequest.pet_id == numero)
    elif alvo.pet_id:
        # Só o vínculo daquele pet.
        _encerrar_pedidos(db, current_clinic.id, ClinicPetLinkRequest.pet_id == alvo.pet_id)
    else:
        _encerrar_pedidos(
            db, current_clinic.id, ClinicPetLinkRequest.local_patient_id.in_([str(i) for i in ids])
        )

    db.commit()
    return {
        "message": "Paciente arquivado. Os atendimentos continuam guardados e podem ser restaurados.",
        "arquivados": arquivados,
    }


@router.post(
    "/atendimentos/{appointment_id}/concluir",
    response_model=ClinicAppointmentResponse,
    summary="Concluir atendimento registrando anamnese, exame físico e desfecho",
)
def conclude_clinic_appointment(
    appointment_id: int,
    conclusion: ClinicAppointmentConclusion,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Conclui o atendimento clínico registrando queixa/anamnese, sinais vitais (peso, temperatura, FC, FR, mucosas),
    diagnóstico, prescrição e aplicação opcional de vacina.
    Caso o paciente esteja vinculado a um Pet oficial, gera automaticamente o histórico em MedicalRecord e Vaccine.
    """
    appointment = _atendimento_editavel(db, current_clinic.id, appointment_id)

    appointment.status = "Concluído"
    if conclusion.queixa_principal is not None:
        appointment.queixa_principal = conclusion.queixa_principal
    if conclusion.temperatura is not None:
        appointment.temperatura = conclusion.temperatura
    if conclusion.peso is not None:
        appointment.peso = conclusion.peso
    if conclusion.frequencia_cardiaca is not None:
        appointment.frequencia_cardiaca = conclusion.frequencia_cardiaca
    if conclusion.frequencia_respiratoria is not None:
        appointment.frequencia_respiratoria = conclusion.frequencia_respiratoria
    if conclusion.mucosas is not None:
        appointment.mucosas = conclusion.mucosas
    if conclusion.diagnostico is not None:
        appointment.diagnostico = conclusion.diagnostico
    if conclusion.prescricao is not None:
        appointment.prescricao = conclusion.prescricao
    if conclusion.vacina_aplicada is not None:
        appointment.vacina_aplicada = conclusion.vacina_aplicada
    if conclusion.vacina_lote is not None:
        appointment.vacina_lote = conclusion.vacina_lote
    if conclusion.vacina_proxima_dose is not None:
        appointment.vacina_proxima_dose = conclusion.vacina_proxima_dose

    # Sincronização com prontuário do tutor se vinculado
    if appointment.pet_id and _approved_link(db, current_clinic.id, appointment.pet_id):
        pet = db.query(Pet).filter(Pet.id == appointment.pet_id).first()
        if pet:
            med_desc = []
            if conclusion.queixa_principal:
                med_desc.append(f"Queixa/Anamnese: {conclusion.queixa_principal}")
            if conclusion.diagnostico:
                med_desc.append(f"Diagnóstico: {conclusion.diagnostico}")
            if conclusion.prescricao:
                med_desc.append(f"Prescrição: {conclusion.prescricao}")
            vitals = []
            if conclusion.peso:
                vitals.append(f"Peso: {conclusion.peso} kg")
                pet.peso = conclusion.peso
            if conclusion.temperatura:
                vitals.append(f"Temp: {conclusion.temperatura} °C")
            if conclusion.frequencia_cardiaca:
                vitals.append(f"FC: {conclusion.frequencia_cardiaca} bpm")
            if conclusion.frequencia_respiratoria:
                vitals.append(f"FR: {conclusion.frequencia_respiratoria} mpm")
            if conclusion.mucosas:
                vitals.append(f"Mucosas: {conclusion.mucosas}")
            if vitals:
                med_desc.append("Sinais Vitais: " + " | ".join(vitals))

            med_record = MedicalRecord(
                pet_id=pet.id,
                tipo=f"Consulta - {current_clinic.nome}",
                descricao="\n".join(med_desc) if med_desc else "Atendimento clínico concluído",
                peso_registrado=conclusion.peso,
            )
            db.add(med_record)

            if conclusion.vacina_aplicada and conclusion.vacina_aplicada.strip():
                try:
                    app_date = date_type.fromisoformat(appointment.date)
                except Exception:
                    app_date = date_type.today()

                prox_date = None
                if conclusion.vacina_proxima_dose:
                    try:
                        prox_date = date_type.fromisoformat(conclusion.vacina_proxima_dose)
                    except Exception:
                        prox_date = None

                vaccine = Vaccine(
                    pet_id=pet.id,
                    nome=conclusion.vacina_aplicada.strip(),
                    data_aplicacao=app_date,
                    proxima_dose=prox_date,
                    lote=conclusion.vacina_lote.strip() if conclusion.vacina_lote else None,
                    veterinario=appointment.vet,
                )
                db.add(vaccine)

    db.commit()
    db.refresh(appointment)
    return _resposta_de_atendimento(db, current_clinic.id, appointment)


@router.post(
    "/solicitar-vinculo",
    response_model=ClinicPetLinkResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Solicitar vínculo de paciente a um Pet cadastrado na LivePet",
)
def request_pet_link(
    link_in: ClinicPetLinkCreate,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Inicia uma solicitação de vínculo com o Pet oficial do tutor pelo código (token público) completo do pet.
    O número do pet não vale: responde igual a um código que não existe. Há um limite de pedidos por hora,
    contando também os códigos errados.
    Antes de "aprovado", a resposta traz só o nome e a espécie do pet.
    """
    if not vinculo_limiter.is_allowed(f"vinculo:{current_clinic.id}"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitos pedidos de vínculo seguidos. Espere cerca de uma hora e tente de novo.",
            headers={"Retry-After": str(vinculo_limiter.window_seconds)},
        )
    codigo = link_in.pet_identifier.strip()
    pet = db.query(Pet).filter(Pet.token_publico == codigo).first()

    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado no LivePet. Confira o código do pet.",
        )

    do_par = db.query(ClinicPetLinkRequest).filter(
        ClinicPetLinkRequest.clinic_id == current_clinic.id,
        ClinicPetLinkRequest.pet_id == pet.id,
    )
    # Já aprovado ou pendente: devolve o pedido que existe, sem criar outro.
    for situacao_atual in ("aprovado", "pendente"):
        existing = do_par.filter(ClinicPetLinkRequest.status == situacao_atual).order_by(
            ClinicPetLinkRequest.id.desc()
        ).first()
        if existing:
            return _resposta_do_pedido(current_clinic, existing)
    # Se o tutor recusou ou desfez, só dá para pedir de novo para este pet depois de 7 dias.
    # "encerrado_clinica" e "cancelado" (a própria clínica arquivou) não geram espera.
    ultimo = do_par.filter(ClinicPetLinkRequest.status.in_(("recusado", "desfeito"))).order_by(
        ClinicPetLinkRequest.atualizado_em.desc()
    ).first()
    if ultimo and ultimo.atualizado_em is not None:
        quando = ultimo.atualizado_em
        if quando.tzinfo is None:
            quando = quando.replace(tzinfo=timezone.utc)
        falta = int((quando + ESPERA_NOVO_PEDIDO - _agora_utc()).total_seconds())
        if falta > 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Este pet não aceitou o vínculo há pouco tempo. Espere 7 dias para pedir de novo.",
                headers={"Retry-After": str(falta)},
            )

    req = ClinicPetLinkRequest(
        clinic_id=current_clinic.id,
        pet_id=pet.id,
        local_patient_id=link_in.local_patient_id,
        mensagem=link_in.mensagem,
        status="pendente",
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    return _resposta_do_pedido(current_clinic, req)


@router.get(
    "/solicitacoes-vinculo",
    response_model=List[ClinicPetLinkResponse],
    summary="Listar solicitações de vínculo feitas pela clínica",
)
def list_clinic_link_requests(
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """
    Retorna o histórico de solicitações de vínculo enviadas pela clínica parceira aos tutores.
    """
    requests = (
        db.query(ClinicPetLinkRequest)
        .filter(ClinicPetLinkRequest.clinic_id == current_clinic.id)
        .order_by(ClinicPetLinkRequest.criado_em.desc())
        .all()
    )
    return [_resposta_do_pedido(current_clinic, r) for r in requests]


@router.get(
    "/publicas",
    response_model=List[ClinicPublicResponse],
    summary="Listar clínicas veterinárias parceiras públicas para busca de tutores",
    response_description="Lista de clínicas veterinárias disponíveis com dados cadastrais e contatos públicos",
)
def list_public_clinics(
    q: Optional[str] = Query(None, description="Termo de busca por nome, endereço ou especialidade"),
    db: Session = Depends(get_db),
):
    """
    Retorna as clínicas veterinárias cadastradas na plataforma para consulta pública pelos tutores.
    Permite filtrar por nome, endereço, CRMV ou texto de apresentação.
    """
    query = servico.so_aprovadas(db.query(Clinic))
    if q and q.strip():
        term = f"%{q.strip().lower()}%"
        from sqlalchemy import func, or_
        query = query.filter(
            or_(
                func.lower(Clinic.nome).like(term),
                func.lower(Clinic.endereco).like(term),
                func.lower(Clinic.sobre).like(term),
                func.lower(Clinic.crmv).like(term),
            )
        )
    return query.order_by(Clinic.nome.asc()).all()


@router.get(
    "/publicas/{clinic_id}",
    response_model=ClinicPublicResponse,
    summary="Consultar dados públicos de uma clínica parceira específica",
)
def get_public_clinic_details(
    clinic_id: int,
    db: Session = Depends(get_db),
):
    """
    Retorna a vitrine e dados de contato públicos de uma clínica veterinária parceira pelo ID.
    """
    clinic = db.query(Clinic).filter(Clinic.id == clinic_id).first()
    if not clinic or not servico.aprovada(clinic):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Clínica veterinária não encontrada.",
        )
    return clinic


# ==============================================================================
# Endpoints de Gestão de Veterinários da Clínica (Issue #53)
# ==============================================================================

@router.get(
    "/veterinarios",
    response_model=List[VeterinarioResponse],
    summary="Listar veterinários da clínica autenticada",
)
def list_veterinarios(
    apenas_ativos: bool = Query(True, description="Filtrar apenas profissionais ativos"),
    db: Session = Depends(get_db),
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Lista todos os médicos veterinários pertencentes ao corpo clínico da clínica autenticada.
    """
    query = db.query(Veterinario).filter(Veterinario.clinic_id == current_clinic.id)
    if apenas_ativos:
        query = query.filter(Veterinario.ativo.is_(True))
    return query.order_by(Veterinario.nome.asc()).all()


@router.post(
    "/veterinarios",
    response_model=VeterinarioResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastrar novo veterinário na clínica autenticada",
)
def create_veterinario(
    vet_in: VeterinarioCreate,
    db: Session = Depends(get_db),
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Adiciona um novo médico veterinário ao corpo clínico da clínica autenticada.
    """
    vet = Veterinario(
        clinic_id=current_clinic.id,
        nome=vet_in.nome,
        crmv=vet_in.crmv,
        especialidade=vet_in.especialidade,
        telefone=vet_in.telefone,
        email=vet_in.email,
        ativo=vet_in.ativo,
    )
    db.add(vet)
    db.commit()
    db.refresh(vet)
    return vet


@router.get(
    "/veterinarios/{vet_id}",
    response_model=VeterinarioResponse,
    summary="Obter detalhes de um veterinário da clínica",
)
def get_veterinario(
    vet_id: int,
    db: Session = Depends(get_db),
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Obtém os dados cadastrais de um médico veterinário pelo ID.
    """
    vet = db.query(Veterinario).filter(
        Veterinario.id == vet_id,
        Veterinario.clinic_id == current_clinic.id,
    ).first()
    if not vet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Veterinário não encontrado nesta clínica.",
        )
    return vet


@router.put(
    "/veterinarios/{vet_id}",
    response_model=VeterinarioResponse,
    summary="Atualizar dados de um veterinário da clínica",
)
def update_veterinario(
    vet_id: int,
    vet_update: VeterinarioUpdate,
    db: Session = Depends(get_db),
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Atualiza os dados de um médico veterinário do corpo clínico.
    """
    vet = db.query(Veterinario).filter(
        Veterinario.id == vet_id,
        Veterinario.clinic_id == current_clinic.id,
    ).first()
    if not vet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Veterinário não encontrado nesta clínica.",
        )

    update_data = vet_update.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(vet, field, val)

    db.commit()
    db.refresh(vet)
    return vet


@router.delete(
    "/veterinarios/{vet_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remover ou desativar veterinário da clínica",
)
def delete_veterinario(
    vet_id: int,
    db: Session = Depends(get_db),
    current_clinic: Clinic = Depends(get_current_clinic),
):
    """
    Remove o registro de um médico veterinário da clínica autenticada.
    """
    vet = db.query(Veterinario).filter(
        Veterinario.id == vet_id,
        Veterinario.clinic_id == current_clinic.id,
    ).first()
    if not vet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Veterinário não encontrado nesta clínica.",
        )

    db.delete(vet)
    db.commit()
    return None


@router.get(
    "/publicas/{clinic_id}/veterinarios",
    response_model=List[VeterinarioPublicResponse],
    summary="Listar veterinários ativos de uma clínica (consulta pública)",
)
def get_public_clinic_veterinarios(
    clinic_id: int,
    db: Session = Depends(get_db),
):
    """
    Retorna a lista de médicos veterinários ativos de uma clínica parceira específica para consulta pública.
    """
    clinic = db.query(Clinic).filter(Clinic.id == clinic_id).first()
    if not clinic or not servico.aprovada(clinic):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Clínica veterinária não encontrada.",
        )
    return db.query(Veterinario).filter(
        Veterinario.clinic_id == clinic_id,
        Veterinario.ativo.is_(True),
    ).order_by(Veterinario.nome.asc()).all()


# ==============================================================================
# Conferência do cadastro
# ==============================================================================

@router.put("/cadastro", response_model=ClinicResponse, summary="Corrigir e reenviar o cadastro")
def corrigir_cadastro(
    dados: CadastroCorrecao,
    background: BackgroundTasks,
    current_clinic: Clinic = Depends(get_current_clinic),
    db: Session = Depends(get_db),
):
    """Só para quem aguarda ou foi recusado. O cadastro volta para a fila de conferência."""
    ja_aprovada = HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Este cadastro já foi aprovado. Use o perfil para mudar os dados.",
    )
    if servico.aprovada(current_clinic):
        raise ja_aprovada
    campos = servico.conferir(dados)  # erro de preenchimento não gasta tentativa
    if not servico.reenvio_limiter.is_allowed(f"clinica:{current_clinic.id}"):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas seguidas. Espere um pouco e tente de novo.",
            headers={"Retry-After": str(servico.reenvio_limiter.window_seconds)},
        )
    if not servico.reenviar(db, current_clinic, campos):
        raise ja_aprovada
    servico.depois_do_envio(background, db, current_clinic)
    return current_clinic


_CABECALHOS_DO_LINK = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
}


def _html(conteudo: str, codigo_http: int = 200) -> HTMLResponse:
    return HTMLResponse(conteudo, status_code=codigo_http, headers=_CABECALHOS_DO_LINK)


def _cadastro_do_link(db: Session, codigo: str):
    """(clínica, "") se o link ainda decide algo; senão (None, motivo)."""
    lido = mensagens.ler_codigo(codigo)
    if lido is None:
        return None, "Este link não vale mais"
    clinic = db.get(Clinic, lido[0])
    registro = clinic.conferencia if clinic else None
    if registro is None:
        return None, "Este link não vale mais"
    if registro.versao != lido[1]:
        return None, "O cadastro mudou: use o e-mail mais recente"
    if registro.situacao != "aguardando":
        return None, "Este cadastro já foi decidido"
    return clinic, ""


def _pagina_do_cadastro(clinic: Clinic, aviso: str = "") -> str:
    registro = clinic.conferencia
    return mensagens.pagina_de_decisao(
        [
            ("Clínica", clinic.nome),
            ("Responsável técnico", registro.responsavel_nome),
            ("CRMV", clinic.crmv),
            ("CNPJ", "Pessoa física, sem CNPJ" if registro.sem_cnpj else clinic.cnpj),
            ("Cidade", " - ".join(p for p in (registro.cidade, registro.uf) if p)),
            ("Telefone", clinic.telefone),
            ("E-mail", clinic.email),
            ("Consulta do CNPJ", servico.resumo_do_sinal(registro.sinal_cnpj)),
        ],
        aviso,
        bool(registro.sem_cnpj),
    )


@router.get("/conferencia/decidir/{codigo}", response_class=HTMLResponse, include_in_schema=False)
def ver_cadastro_para_decidir(codigo: str, db: Session = Depends(get_db)):
    """Abrir o link só mostra os dados: quem decide é o botão."""
    clinic, problema = _cadastro_do_link(db, codigo)
    if clinic is None:
        return _html(mensagens.pagina(problema), 410)
    return _html(_pagina_do_cadastro(clinic))


@router.post("/conferencia/decidir/{codigo}", response_class=HTMLResponse, include_in_schema=False)
def decidir_cadastro_pelo_link(
    codigo: str,
    background: BackgroundTasks,
    acao: str = Form(""),
    motivo: str = Form(""),
    outro: str = Form(""),
    crmv_visto: str = Form(""),
    db: Session = Depends(get_db),
):
    clinic, problema = _cadastro_do_link(db, codigo)
    if clinic is None:
        return _html(mensagens.pagina(problema), 410)
    if acao not in ("aprovar", "recusar"):
        return _html(_pagina_do_cadastro(clinic, "Escolha aprovar ou recusar."), 422)
    aprovar = acao == "aprovar"
    razao = "" if aprovar else (" ".join(outro.split()) or motivo.strip())[:500]
    if not aprovar and not razao:
        return _html(_pagina_do_cadastro(clinic, "Para recusar, escolha ou escreva o motivo."), 422)
    if aprovar and not regras.crmv_confere(crmv_visto, clinic.crmv):
        return _html(_pagina_do_cadastro(clinic, "O CRMV digitado não é o do cadastro. Nada mudou."), 422)
    registro = clinic.conferencia
    para, nome, responsavel = clinic.email, clinic.nome, registro.responsavel_nome
    if not servico.decidir(db, clinic.id, registro.versao, aprovar, razao, crmv_visto):
        return _html(mensagens.pagina("Este cadastro já foi decidido"), 410)
    mensagens.avisar_clinica(background, para, nome, responsavel, aprovar, razao)
    return _html(mensagens.pagina("Cadastro aprovado" if aprovar else "Cadastro recusado"))


# Únicas rotas que respondem sem o cadastro aprovado (ou sem sessão).
_SEM_TRAVA = frozenset({
    register_clinic,
    login_clinic,
    get_current_clinic_profile,
    get_clinic_profile_alias,
    get_clinic_species,
    list_public_clinics,
    get_public_clinic_details,
    get_public_clinic_veterinarios,
    corrigir_cadastro,
    ver_cadastro_para_decidir,
    decidir_cadastro_pelo_link,
})
