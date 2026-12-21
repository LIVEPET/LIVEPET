import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import get_client_ip, public_qr_rate_limiter
from app.models.pet import Pet
from app.models.user import User
from app.models.vaccine import Vaccine
from app.models.medical_record import MedicalRecord
from app.models.care_contact import CareContact
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.clinic_appointment import ClinicAppointment
from app.schemas.pet import (
    PetCreate,
    PetExploreResponse,
    PetPublicResponse,
    PetResponse,
    PetUpdate,
)
from app.schemas.vaccine import VaccineResponse
from app.schemas.medical_record import MedicalRecordResponse
from app.schemas.care_contact import CareContactCreate, CareContactResponse
from app.schemas.clinic_link import ClinicPetLinkAction, ClinicPetLinkResponse

router = APIRouter(tags=["Pets"])


def _texto_comparavel(valor: Optional[str]) -> str:
    """Nome sem diferença de maiúsculas nem de espaços sobrando."""
    return " ".join((valor or "").split()).casefold()


def _telefone_comparavel(valor: Optional[str]) -> str:
    """Só os dígitos, com DDD e sem o código do Brasil; vazio quando está incompleto."""
    digitos = "".join(c for c in (valor or "") if c in "0123456789").lstrip("0")
    if len(digitos) in (12, 13) and digitos.startswith("55"):
        digitos = digitos[2:]
    return digitos if len(digitos) in (10, 11) else ""


def _atendimentos_do_pedido(
    db: Session, link_req: ClinicPetLinkRequest, pet: Pet, tutor: User
) -> List[int]:
    """
    Atendimentos da clínica, ainda sem pet, com o mesmo nome de pet, de tutor e o mesmo
    telefone. O atendimento indicado no pedido segue a mesma regra: pode ser a ficha de
    outro pet. Se o tutor tem dois pets com este nome, não dá para saber de qual é: nenhum.
    """
    nome_tutor = _texto_comparavel(tutor.nome)
    telefone_tutor = _telefone_comparavel(tutor.telefone)
    if not nome_tutor or not telefone_tutor:
        return []

    nome_pet = _texto_comparavel(pet.nome)
    nomes_dos_pets = [_texto_comparavel(nome) for (nome,) in db.query(Pet.nome).filter(Pet.user_id == tutor.id)]
    if nomes_dos_pets.count(nome_pet) != 1:
        return []

    candidatos = (
        db.query(
            ClinicAppointment.id,
            ClinicAppointment.pet_name,
            ClinicAppointment.tutor,
            ClinicAppointment.phone,
        )
        .filter(
            ClinicAppointment.clinic_id == link_req.clinic_id,
            ClinicAppointment.pet_id.is_(None),
            ClinicAppointment.arquivado_em.is_(None),  # arquivado não volta a se ligar a pet
        )
        .all()
    )
    return [
        a.id
        for a in candidatos
        if _texto_comparavel(a.tutor) == nome_tutor
        and _telefone_comparavel(a.phone) == telefone_tutor
        and _texto_comparavel(a.pet_name) == nome_pet
    ]



@router.get(
    "/pets/especies",
    response_model=List[str],
    summary="Listar espécies cadastradas no sistema",
)
def list_species(db: Session = Depends(get_db)):
    """Retorna as espécies de animais disponíveis no sistema LivePet."""
    default_species = ["Cão", "Gato", "Ave", "Roedor", "Réptil", "Outro"]
    db_species = [
        s[0].strip()
        for s in db.query(Pet.especie).distinct().filter(Pet.especie.isnot(None)).all()
        if s[0] and s[0].strip()
    ]
    species_set = set(default_species)
    for sp in db_species:
        species_set.add(sp)

    priority = ["Cão", "Cachorro", "Gato"]
    top = [sp for sp in priority if sp in species_set]
    remaining = sorted(list(species_set - set(top)))
    return top + remaining


@router.post(
    "/pets",
    response_model=PetResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastrar um novo pet para o tutor autenticado",
)
def create_pet(
    pet_in: PetCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Cadastra um novo animal vinculado automaticamente ao ID do tutor autenticado no token.
    Gera um identificador único seguro (token_publico) para geração de QR Code.
    """
    # Gera sempre no servidor um token de alta entropia para o QR Code
    token_publico = uuid.uuid4().hex
    while db.query(Pet).filter(Pet.token_publico == token_publico).first():
        token_publico = uuid.uuid4().hex

    pet = Pet(
        user_id=current_user.id,
        nome=pet_in.nome,
        especie=pet_in.especie,
        raca=pet_in.raca,
        porte=pet_in.porte,
        sexo=pet_in.sexo,
        data_nascimento=pet_in.data_nascimento,
        cor=pet_in.cor,
        peso=pet_in.peso,
        foto_url=pet_in.foto_url,
        microchip=pet_in.microchip,
        token_publico=token_publico,
    )

    db.add(pet)
    db.commit()
    db.refresh(pet)
    return pet


@router.get(
    "/pets",
    response_model=List[PetResponse],
    summary="Listar todos os pets do tutor autenticado",
)
def list_my_pets(
    limit: Optional[int] = Query(None, ge=1, le=100, description="Limite de registros para paginação"),
    offset: Optional[int] = Query(0, ge=0, description="Offset de registros para paginação"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna exclusivamente a lista de animais pertencentes ao tutor logado.
    """
    query = (
        db.query(Pet)
        .filter(Pet.user_id == current_user.id)
        .order_by(Pet.id.desc())
    )
    if offset:
        query = query.offset(offset)
    if limit is not None:
        query = query.limit(limit)
    return query.all()


@router.get(
    "/pets/explore",
    response_model=List[PetExploreResponse],
    summary="Listar pets da comunidade disponíveis para match/descoberta",
)
def list_explore_pets(
    limit: Optional[int] = Query(None, ge=1, le=100, description="Limite de registros para paginação"),
    offset: Optional[int] = Query(0, ge=0, description="Offset de registros para paginação"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna exclusivamente pets de outros tutores (excluindo os pets pertencentes ao usuário logado).
    Garante que o tutor nunca veja ou dê match em seus próprios pets no MatchPet.
    """
    query = (
        db.query(Pet)
        .filter(Pet.user_id != current_user.id)
        .order_by(Pet.id.desc())
    )
    if offset:
        query = query.offset(offset)
    if limit is not None:
        query = query.limit(limit)
    pets = query.all()
    res = []
    for p in pets:
        tutor = p.tutor
        cidade_desc = None
        if tutor and tutor.cidade:
            cidade_desc = f"{tutor.cidade}, {tutor.estado}" if tutor.estado else tutor.cidade

        res.append(
            PetExploreResponse(
                id=p.id,
                nome=p.nome,
                especie=p.especie,
                raca=p.raca,
                foto_url=p.foto_url,
                tutor_cidade=cidade_desc,
            )
        )
    return res


@router.get(
    "/pets/solicitacoes-clinica",
    response_model=List[ClinicPetLinkResponse],
    summary="Listar solicitações de vínculo de clínicas pendentes para os pets do tutor",
)
def list_tutor_clinic_link_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna as solicitações de clínicas para acessar/vincular os pets do tutor logado.
    """
    user_pet_ids = [p.id for p in db.query(Pet.id).filter(Pet.user_id == current_user.id).all()]
    if not user_pet_ids:
        return []

    requests = (
        db.query(ClinicPetLinkRequest)
        .filter(ClinicPetLinkRequest.pet_id.in_(user_pet_ids))
        .order_by(ClinicPetLinkRequest.criado_em.desc())
        .all()
    )
    out = []
    for r in requests:
        pet = r.pet
        clinic = r.clinic
        out.append(
            ClinicPetLinkResponse(
                id=r.id,
                clinic_id=r.clinic_id,
                clinic_name=clinic.nome if clinic else "Clínica",
                pet_id=pet.id if pet else 0,
                pet_name=pet.nome if pet else "Pet",
                pet_species=pet.especie if pet else None,
                pet_breed=pet.raca if pet else None,
                pet_photo=pet.foto_url if pet else None,
                tutor_name=current_user.nome,
                local_patient_id=r.local_patient_id,
                status=r.status,
                mensagem=r.mensagem,
                criado_em=r.criado_em,
                atualizado_em=r.atualizado_em,
            )
        )
    return out


@router.post(
    "/pets/solicitacoes-clinica/{request_id}/responder",
    response_model=ClinicPetLinkResponse,
    summary="Aprovar ou recusar solicitação de vínculo enviada pela clínica",
)
def respond_clinic_link_request(
    request_id: int,
    action: ClinicPetLinkAction,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Tutor aprova ou recusa o vínculo do seu pet com a clínica solicitante.
    Cada pedido aceita uma única resposta; depois dela, a clínica precisa enviar outro.
    """
    link_req = db.query(ClinicPetLinkRequest).filter(ClinicPetLinkRequest.id == request_id).first()
    if not link_req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitação não encontrada.",
        )

    pet = link_req.pet
    if not pet or pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado a esta solicitação.",
        )

    novo_status = "aprovado" if action.acao == "aprovar" else "recusado"
    # A condição vai junto na gravação para que duas respostas ao mesmo tempo não valham.
    respondido = (
        db.query(ClinicPetLinkRequest)
        .filter(
            ClinicPetLinkRequest.id == link_req.id,
            ClinicPetLinkRequest.status == "pendente",
        )
        .update({ClinicPetLinkRequest.status: novo_status}, synchronize_session=False)
    )
    if not respondido:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este pedido já foi respondido. Atualize a página para ver a situação dele.",
        )

    if novo_status == "aprovado":
        atendimentos = _atendimentos_do_pedido(db, link_req, pet, current_user)
        if atendimentos:
            db.query(ClinicAppointment).filter(
                ClinicAppointment.id.in_(atendimentos),
                ClinicAppointment.pet_id.is_(None),
            ).update({ClinicAppointment.pet_id: pet.id}, synchronize_session=False)

    db.commit()
    db.refresh(link_req)

    return ClinicPetLinkResponse(
        id=link_req.id,
        clinic_id=link_req.clinic_id,
        clinic_name=link_req.clinic.nome if link_req.clinic else "Clínica",
        pet_id=pet.id,
        pet_name=pet.nome,
        pet_species=pet.especie,
        pet_breed=pet.raca,
        pet_photo=pet.foto_url,
        tutor_name=current_user.nome,
        local_patient_id=link_req.local_patient_id,
        status=link_req.status,
        mensagem=link_req.mensagem,
        criado_em=link_req.criado_em,
        atualizado_em=link_req.atualizado_em,
    )


@router.post(
    "/pets/solicitacoes-clinica/{request_id}/desfazer",
    response_model=ClinicPetLinkResponse,
    summary="Desfazer o vínculo aprovado com uma clínica",
)
def undo_clinic_link(
    request_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    O tutor retira a permissão dada à clínica. Só vale para pedido "aprovado" e só para o dono do pet.
    Todos os pedidos aprovados da mesma clínica para o mesmo pet viram "desfeito" e os pendentes viram
    "cancelado". A clínica perde na hora a leitura e a escrita dos dados do pet e só volta com um novo
    pedido aprovado. O que ela mesma registrou nos atendimentos dela continua com ela.
    """
    link_req = db.query(ClinicPetLinkRequest).filter(ClinicPetLinkRequest.id == request_id).first()
    if not link_req:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitação não encontrada.",
        )

    pet = link_req.pet
    if not pet or pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado a esta solicitação.",
        )

    # A condição vai junto na gravação para que dois cliques ao mesmo tempo valham um só.
    desfeito = (
        db.query(ClinicPetLinkRequest)
        .filter(
            ClinicPetLinkRequest.id == link_req.id,
            ClinicPetLinkRequest.status == "aprovado",
        )
        .update({ClinicPetLinkRequest.status: "desfeito"}, synchronize_session=False)
    )
    if not desfeito:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este vínculo não está mais aprovado. Atualize a página para ver a situação dele.",
        )

    do_par = (
        db.query(ClinicPetLinkRequest)
        .filter(
            ClinicPetLinkRequest.clinic_id == link_req.clinic_id,
            ClinicPetLinkRequest.pet_id == link_req.pet_id,
        )
    )
    do_par.filter(ClinicPetLinkRequest.status == "aprovado").update(
        {ClinicPetLinkRequest.status: "desfeito"}, synchronize_session=False
    )
    do_par.filter(ClinicPetLinkRequest.status == "pendente").update(
        {ClinicPetLinkRequest.status: "cancelado"}, synchronize_session=False
    )

    db.commit()
    db.refresh(link_req)

    return ClinicPetLinkResponse(
        id=link_req.id,
        clinic_id=link_req.clinic_id,
        clinic_name=link_req.clinic.nome if link_req.clinic else "Clínica",
        pet_id=pet.id,
        pet_name=pet.nome,
        pet_species=pet.especie,
        pet_breed=pet.raca,
        pet_photo=pet.foto_url,
        tutor_name=current_user.nome,
        local_patient_id=link_req.local_patient_id,
        status=link_req.status,
        mensagem=link_req.mensagem,
        criado_em=link_req.criado_em,
        atualizado_em=link_req.atualizado_em,
    )


@router.get(
    "/pets/{pet_id}",
    response_model=PetResponse,
    summary="Consultar detalhes de um pet do tutor",
)
def get_pet(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna os detalhes de um pet específico.
    Impede que um usuário visualize o pet de outro tutor (retorna 404).
    """
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )

    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    return pet


@router.put(
    "/pets/{pet_id}",
    response_model=PetResponse,
    summary="Atualizar dados de um pet",
)
def update_pet(
    pet_id: int,
    pet_in: PetUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Atualiza parcialmente os dados do pet pertencente ao tutor logado.
    Impede que um usuário altere o pet de outro tutor (retorna 403).
    """
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )

    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    update_data = pet_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(pet, field, value)

    db.commit()
    db.refresh(pet)
    return pet


@router.delete(
    "/pets/{pet_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Excluir um pet do tutor",
)
def delete_pet(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Remove o pet do sistema com exclusão em cascata de registros vinculados.
    Impede que um usuário remova o pet de outro tutor (retorna 403).
    """
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )

    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    db.delete(pet)
    db.commit()
    return None


@router.get(
    "/public/pet/{token_publico}",
    response_model=PetPublicResponse,
    summary="Consulta pública de emergência via QR Code",
    tags=["Emergência / QR Code"],
)
def get_public_pet_emergency(
    request: Request,
    token_publico: str,
    db: Session = Depends(get_db),
):
    """
    Rota pública aberta (sem necessidade de login) para leitura do QR Code.
    Devolve só o básico (LGPD): foto, nome, espécie, vacinas e o telefone do tutor,
    usado nos botões de ligar e WhatsApp.
    Protegido por rate limiting para mitigar abusos e web scraping automatizado.
    """
    client_ip = get_client_ip(request)
    if not public_qr_rate_limiter.is_allowed(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas consultas ao QR Code em curto período. Por favor, aguarde alguns instantes.",
        )

    pet = db.query(Pet).filter(Pet.token_publico == token_publico).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Animal não encontrado para o código de QR Code fornecido.",
        )

    return {
        "nome": pet.nome,
        "especie": pet.especie,
        "foto_url": pet.foto_url,
        "tutor_telefone": pet.tutor.telefone if pet.tutor else None,
        "vacinas_principais": [
            {"nome": v.nome, "data_aplicacao": v.data_aplicacao} for v in (pet.vaccines or [])
        ],
    }


@router.get(
    "/pets/{pet_id}/qrcode",
    summary="Obter link e metadados do QR Code do animal",
)
def get_pet_qrcode_data(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Retorna a URL pública de emergência e informações para gravação do QR Code físico.
    """
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )

    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado.",
        )

    public_scan_url = f"https://livepet-1.onrender.com/cartao?token={pet.token_publico}"
    api_emergency_url = f"https://livepet.onrender.com/api/v1/public/pet/{pet.token_publico}"

    return {
        "pet_id": pet.id,
        "nome": pet.nome,
        "token_publico": pet.token_publico,
        "public_scan_url": public_scan_url,
        "api_emergency_url": api_emergency_url,
    }


# ==========================================
# Dados de saúde: o tutor só consulta
# ==========================================
# Vacina e prontuário só nascem na área da clínica (app/api/routers/clinicas.py).
# Não recrie aqui rotas em que o tutor grave ou apague dados veterinários.

SOMENTE_VETERINARIO = (
    "Somente o veterinário pode registrar ou apagar dados de saúde. "
    "Peça à clínica que atende o seu pet."
)


@router.post("/pets/{pet_id}/vaccines", status_code=status.HTTP_403_FORBIDDEN, summary="Recusado: só o veterinário registra vacina")
@router.delete("/pets/{pet_id}/vaccines/{vaccine_id}", status_code=status.HTTP_403_FORBIDDEN, summary="Recusado: só o veterinário altera vacina")
@router.post("/pets/{pet_id}/medical-records", status_code=status.HTTP_403_FORBIDDEN, summary="Recusado: só o veterinário registra prontuário")
@router.delete("/pets/{pet_id}/medical-records/{record_id}", status_code=status.HTTP_403_FORBIDDEN, summary="Recusado: só o veterinário altera prontuário")
def recusar_dado_veterinario_do_tutor(current_user: User = Depends(get_current_user)):
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=SOMENTE_VETERINARIO)


# ==========================================
# Endpoints de Vacinas (Issue #19): leitura
# ==========================================


@router.get(
    "/pets/{pet_id}/vaccines",
    response_model=List[VaccineResponse],
    summary="Listar todas as vacinas do pet",
)
def list_pet_vaccines(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )
    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    return (
        db.query(Vaccine)
        .filter(Vaccine.pet_id == pet_id)
        .order_by(Vaccine.data_aplicacao.desc())
        .all()
    )


# ==========================================
# Endpoints de Prontuário Médico (Issue #19): leitura
# ==========================================


@router.get(
    "/pets/{pet_id}/medical-records",
    response_model=List[MedicalRecordResponse],
    summary="Listar histórico clínico cronológico do pet",
)
def list_pet_medical_records(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )
    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    return (
        db.query(MedicalRecord)
        .filter(MedicalRecord.pet_id == pet_id)
        .order_by(MedicalRecord.data_registro.desc())
        .all()
    )


@router.post(
    "/pets/{pet_id}/care-contacts",
    response_model=CareContactResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Adicionar contato de emergência ou cuidador para o pet",
)
def create_pet_care_contact(
    pet_id: int,
    contact_in: CareContactCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )
    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    contact = CareContact(
        pet_id=pet_id,
        nome=contact_in.nome,
        funcao=contact_in.funcao,
        categoria=contact_in.categoria or "emergency",
        telefone=contact_in.telefone,
        email=contact_in.email,
        foto_url=contact_in.foto_url,
        relacao_tutor=contact_in.relacao_tutor,
        relacao_pet=contact_in.relacao_pet,
        nivel_vinculo=contact_in.nivel_vinculo or "Alto",
        observacoes=contact_in.observacoes,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return contact


@router.get(
    "/pets/{pet_id}/care-contacts",
    response_model=List[CareContactResponse],
    summary="Listar contatos da rede de cuidados e emergência do pet",
)
def list_pet_care_contacts(
    pet_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )
    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado: este animal pertence a outro tutor.",
        )

    return (
        db.query(CareContact)
        .filter(CareContact.pet_id == pet_id)
        .order_by(CareContact.criado_em.asc())
        .all()
    )


@router.delete(
    "/pets/{pet_id}/care-contacts/{contact_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Remover um contato de emergência ou cuidador do pet",
)
def delete_pet_care_contact(
    pet_id: int,
    contact_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pet = db.query(Pet).filter(Pet.id == pet_id).first()
    if not pet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pet não encontrado.",
        )
    if pet.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso não autorizado.",
        )

    contact = (
        db.query(CareContact)
        .filter(CareContact.id == contact_id, CareContact.pet_id == pet_id)
        .first()
    )
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Contato não encontrado.",
        )

    db.delete(contact)
    db.commit()
    return None



