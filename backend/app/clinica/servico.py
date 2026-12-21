"""Situação do cadastro da clínica: registrar, reenviar, decidir e o que cada um pode ver."""
import json
import logging
from datetime import datetime, timedelta, timezone

from fastapi.exceptions import RequestValidationError
from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app.clinica import consulta, mensagens, regras
from app.clinica.config import config, ligada
from app.core.security import InMemoryRateLimiter
from app.models.clinic import Clinic
from app.models.clinica_conferencia import ClinicaConferencia

logger = logging.getLogger(__name__)

APROVADAS = ("aprovada", "dispensada")
CARGO_DO_RESPONSAVEL = "Responsável técnico"
reenvio_limiter = InMemoryRateLimiter(max_requests=3, window_seconds=3600)  # por conta


def _agora():
    return datetime.now(timezone.utc)


def aprovada(clinic: Clinic) -> bool:
    """Sem registro = clínica anterior à conferência. Tempo nunca aprova."""
    return clinic.conferencia is None or clinic.conferencia.situacao in APROVADAS


def so_aprovadas(consulta_de_clinicas):
    return consulta_de_clinicas.outerjoin(
        ClinicaConferencia, ClinicaConferencia.clinic_id == Clinic.id
    ).filter(or_(ClinicaConferencia.clinic_id.is_(None), ClinicaConferencia.situacao.in_(APROVADAS)))


def dados_da_resposta(clinic: Clinic) -> dict:
    """O que só a própria clínica vê além do cadastro."""
    registro = clinic.conferencia
    situacao = "aprovada" if aprovada(clinic) else registro.situacao
    return {
        "conferencia": {
            "situacao": situacao,
            "enviado_em": registro.enviado_em if registro else None,
            "motivo": registro.motivo if registro and situacao == "recusada" else None,
            "avisa_por_email": mensagens.avisa_por_email(),
        },
        **{c: getattr(registro, c, None) for c in ("responsavel_nome", "cidade", "uf", "sem_cnpj")},
    }


def _recusar_campos(erros: dict):
    raise RequestValidationError(
        [{"type": "value_error", "loc": ("body", c), "msg": f"Value error, {t}"} for c, t in erros.items()]
    )


def preparar_cadastro(dados) -> dict:
    """Campos a gravar no POST /register.

    A tela antiga (sem nenhum campo novo) e a conferência desligada não são barradas.
    """
    novos = ("sem_cnpj", "cidade", "uf", "responsavel_nome")
    if ligada() and any(getattr(dados, c) is not None for c in novos):
        limpo, erros = regras.validar(dados)
        if erros:
            _recusar_campos(erros)
        return limpo
    cnpj = regras.limpar_cnpj(dados.cnpj)
    return {
        "nome": dados.nome,
        "crmv": dados.crmv,
        "cnpj": cnpj if regras.cnpj_valido(cnpj) else dados.cnpj,
        "telefone": dados.telefone,
        "sem_cnpj": dados.sem_cnpj,
        "cidade": regras.texto(dados.cidade) or None,
        "uf": regras.texto(dados.uf).upper() or None,
        "responsavel_nome": regras.texto(dados.responsavel_nome) or None,
    }


def _local(cidade, uf) -> str:
    return " - ".join(p for p in (cidade, uf) if p)


def _equipe(nome, crmv) -> str:
    # Mesmo formato que a página de parcerias já lê.
    return json.dumps([{"name": nome, "role": CARGO_DO_RESPONSAVEL, "crmv": crmv or ""}], ensure_ascii=False)


def _so_o_responsavel(equipe) -> bool:
    try:
        membros = json.loads(equipe or "[]")
        return len(membros) == 0 or (len(membros) == 1 and membros[0].get("role") == CARGO_DO_RESPONSAVEL)
    except (ValueError, TypeError, AttributeError):
        return False


def _perfil_publico(clinic: Clinic, campos: dict, local_anterior: str = "") -> None:
    local = _local(campos.get("cidade"), campos.get("uf"))
    if local and (not clinic.endereco or clinic.endereco == local_anterior):
        clinic.endereco = local
    if campos.get("responsavel_nome") and _so_o_responsavel(clinic.equipe):
        clinic.equipe = _equipe(campos["responsavel_nome"], clinic.crmv)


def registrar(db: Session, clinic: Clinic, campos: dict) -> None:
    """Na mesma transação do cadastro: se falhar, a clínica também não é criada."""
    _perfil_publico(clinic, campos)
    db.add(ClinicaConferencia(
        clinic=clinic,
        situacao="aguardando" if ligada() else "dispensada",
        versao=1,
        enviado_em=_agora(),
        **{c: campos.get(c) for c in ("responsavel_nome", "cidade", "uf", "sem_cnpj")},
    ))


def conferir(dados) -> dict:
    """Campos limpos do cadastro completo, ou 422 com o erro de cada campo."""
    limpo, erros = regras.validar(dados)
    if erros:
        _recusar_campos(erros)
    return limpo


def _ja_consultado(guardado, cnpj) -> bool:
    """Este CNPJ já teve resposta: reenviar o cadastro não repete a consulta."""
    try:
        sinal = json.loads(guardado)
        return sinal["cnpj"] == cnpj and sinal["resultado"] in (consulta.ENCONTRADO, consulta.NAO_ENCONTRADO)
    except (TypeError, ValueError, KeyError):
        return False


def reenviar(db: Session, clinic: Clinic, limpo: dict) -> bool:
    """PUT /cadastro: grava a correção e volta para a fila. Falso se foi aprovada nesse meio tempo."""
    registro = clinic.conferencia
    local_anterior = _local(registro.cidade, registro.uf)
    volta = {c: limpo[c] for c in ("responsavel_nome", "cidade", "uf", "sem_cnpj")}
    if not _ja_consultado(registro.sinal_cnpj, limpo["cnpj"]):
        volta.update(sinal_cnpj=None, consultado_em=None)
    # A conferência primeiro, num comando só: a versão sobe no banco (dois envios juntos contam
    # os dois) e uma aprovação que acabou de entrar não é levada para dados que ninguém viu.
    na_fila = db.execute(
        update(ClinicaConferencia)
        .where(ClinicaConferencia.clinic_id == clinic.id, ClinicaConferencia.situacao.notin_(APROVADAS))
        .values(
            situacao="aguardando",
            versao=ClinicaConferencia.versao + 1,
            enviado_em=_agora(),
            decidido_em=None,
            motivo=None,
            **volta,
        )
        .execution_options(synchronize_session=False)
    ).rowcount == 1
    if not na_fila:
        db.rollback()
        return False
    for campo in ("nome", "crmv", "cnpj", "telefone"):
        setattr(clinic, campo, limpo[campo])
    _perfil_publico(clinic, limpo, local_anterior)
    db.commit()
    db.refresh(clinic)
    return True


def depois_do_envio(tarefas, db: Session, clinic: Clinic) -> None:
    """Consulta e avisos, fora do caminho da resposta."""
    registro = clinic.conferencia
    if registro is None or registro.situacao != "aguardando":
        return
    # Roda depois da resposta: e-mail ou consulta lentos não seguram a conexão do banco.
    tarefas.add_task(db.close)
    mensagens.avisar_dona(tarefas, clinic.id, registro.versao, clinic.nome, _local(registro.cidade, registro.uf))
    cnpj = regras.limpar_cnpj(clinic.cnpj)
    if regras.cnpj_valido(cnpj) and not registro.sinal_cnpj:
        tarefas.add_task(_guardar_sinal, db.get_bind(), clinic.id, registro.versao, cnpj)


def _guardar_sinal(bind, clinic_id: int, versao: int, cnpj: str) -> None:
    sinal = consulta.consultar_cnpj(cnpj)
    if sinal is None:
        return
    with Session(bind) as db:
        db.execute(
            update(ClinicaConferencia)
            .where(ClinicaConferencia.clinic_id == clinic_id, ClinicaConferencia.versao == versao)
            .values(sinal_cnpj=json.dumps(sinal, ensure_ascii=False), consultado_em=_agora())
        )
        db.commit()


def decidir(db: Session, clinic_id: int, versao: int, aprovar: bool, motivo: str = "", crmv_visto: str = "") -> bool:
    """Só vale uma vez, e só para o envio que a pessoa viu. Aprovar exige o CRMV conferido."""
    if aprovar:
        clinic = db.get(Clinic, clinic_id)
        if clinic is None or not regras.crmv_confere(crmv_visto, clinic.crmv):
            return False
    agora = _agora()
    feito = db.execute(
        update(ClinicaConferencia)
        .where(
            ClinicaConferencia.clinic_id == clinic_id,
            ClinicaConferencia.versao == versao,
            ClinicaConferencia.situacao == "aguardando",
        )
        .values(
            situacao="aprovada" if aprovar else "recusada",
            motivo=None if aprovar else motivo[:500],
            decidido_em=agora,
            crmv_conferido_em=agora if aprovar else None,
        )
    ).rowcount == 1
    db.commit()
    return feito


def anotar_mudanca(clinic: Clinic, dados) -> None:
    """CNPJ ou CRMV trocado depois de aprovada: entra na lista para conferir de novo, sem bloquear."""
    mudou = any(
        getattr(dados, c) is not None and igual(getattr(dados, c)) != igual(getattr(clinic, c))
        for c, igual in (("cnpj", regras.limpar_cnpj), ("crmv", regras.texto))
    )
    if not mudou:
        return
    if clinic.conferencia is None:
        clinic.conferencia = ClinicaConferencia(situacao="dispensada", versao=1, enviado_em=_agora())
    clinic.conferencia.mudou_depois_em = _agora()


def expurgar_recusados(db: Session) -> int:
    """Só roda com CLINICA_RETENCAO_DIAS preenchida. Pendente nunca é apagado."""
    dias = config.CLINICA_RETENCAO_DIAS.strip()
    if not dias.isdigit() or int(dias) < 1:
        return 0
    try:
        return _apagar_recusados_antes_de(db, _agora() - timedelta(days=int(dias)))
    except Exception as erro:  # o cadastro que disparou a limpeza já está gravado
        db.rollback()
        logger.warning("Limpeza de cadastros recusados falhou: %s", type(erro).__name__)
        return 0


def _apagar_recusados_antes_de(db: Session, limite) -> int:
    velhas = (
        db.query(Clinic)
        .join(ClinicaConferencia, ClinicaConferencia.clinic_id == Clinic.id)
        .filter(
            ClinicaConferencia.situacao == "recusada",
            ClinicaConferencia.decidido_em < limite,
        )
        .all()
    )
    for clinic in velhas:
        db.delete(clinic)
    db.commit()
    if velhas:
        logger.info("Cadastros recusados apagados pelo prazo: %s", len(velhas))
    return len(velhas)


def resumo_do_sinal(sinal_guardado) -> str:
    """Uma linha com o que a consulta de CNPJ achou, para quem decide."""
    try:
        s = json.loads(sinal_guardado)
        partes = [s["resultado"]]
        if s.get("situacao"):
            partes.append(f"situação {s['situacao']}")
        partes += [p for p in (s.get("razao_social"), s.get("nome_fantasia"), s.get("cidade_uf")) if p]
        if "atividade_veterinaria" in s:
            partes.append("atividade veterinária: " + ("sim" if s["atividade_veterinaria"] else "não"))
        base = s.get("base_atualizada_em") or "não informada"
        partes.append(f"fonte {consulta.NOMES.get(s['fonte'], s['fonte'])}, data da base {base}")
        partes.append(consulta.AVISO)
        return "; ".join(str(p) for p in partes)
    except (TypeError, ValueError, KeyError):
        return ""
