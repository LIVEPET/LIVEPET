"""Esqueci minha senha: código de 6 dígitos enviado ao e-mail do cadastro."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from html import escape

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core import email as correio
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    forgot_password_limiter,
    get_client_ip,
    get_password_hash,
    login_account_limiter,
    reset_password_limiter,
)
from app.models.password_reset import PasswordResetCode
from app.models.user import User
from app.schemas.user import ForgotPasswordRequest, MessageResponse, ResetPasswordRequest

router = APIRouter(prefix="/auth", tags=["Autenticação"])

VALIDADE_MINUTOS = 15
MAX_TENTATIVAS = 5
INTERVALO_SEGUNDOS = 60
MAX_CODIGOS_POR_HORA = 5

# A mesma resposta para e-mail com e sem cadastro, para não revelar quem tem conta.
AVISO_ENVIO = "Se este e-mail tiver cadastro no LivePet, enviamos um código para ele."
CODIGO_INVALIDO = "Código incorreto ou vencido. Confira o e-mail ou peça um novo código."


def _agora() -> datetime:
    return datetime.now(timezone.utc)


def _com_fuso(momento: datetime) -> datetime:
    # O SQLite devolve datas sem fuso; o PostgreSQL devolve com fuso.
    return momento if momento.tzinfo else momento.replace(tzinfo=timezone.utc)


def _hash_codigo(user_id: int, codigo: str) -> str:
    return hmac.new(
        settings.SECRET_KEY.encode(), f"{user_id}:{codigo}".encode(), hashlib.sha256
    ).hexdigest()


def _mensagem(nome: str, codigo: str):
    primeiro = (nome or "").split(" ")[0]
    ola = f"Olá, {primeiro}!" if primeiro else "Olá!"
    texto = (
        f"{ola}\n\nSeu código para criar uma nova senha no LivePet é: {codigo}\n"
        f"Ele vale por {VALIDADE_MINUTOS} minutos.\n\n"
        "Se você não pediu, ignore este e-mail: sua senha continua a mesma."
    )
    html = (
        '<div style="font-family:Arial,sans-serif;max-width:440px;margin:0 auto;color:#1f2937">'
        '<h2 style="color:#0F6C40;margin:0 0 12px">LivePet</h2>'
        f"<p>{escape(ola)}</p><p>Seu código para criar uma nova senha é:</p>"
        '<p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#0F6C40;'
        f'background:#eef7f2;padding:16px;text-align:center;border-radius:12px">{codigo}</p>'
        f"<p>Ele vale por {VALIDADE_MINUTOS} minutos.</p>"
        '<p style="color:#6b7280;font-size:13px">Se você não pediu, ignore este e-mail: '
        "sua senha continua a mesma.</p></div>"
    )
    return texto, html


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Enviar código para criar uma nova senha",
)
def forgot_password(
    request: Request,
    dados: ForgotPasswordRequest,
    tarefas: BackgroundTasks,
    db: Session = Depends(get_db),
):
    if not forgot_password_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitos pedidos de código. Por favor, aguarde alguns minutos.",
        )
    if not correio.email_configurado():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="A recuperação de senha está temporariamente indisponível.",
        )

    resposta = {"message": AVISO_ENVIO}
    user = db.query(User).filter(User.email == dados.email.lower()).first()
    if not user:
        return resposta

    agora = _agora()
    codigos = db.query(PasswordResetCode).filter(PasswordResetCode.user_id == user.id)
    recentes = codigos.filter(PasswordResetCode.criado_em > agora - timedelta(hours=1)).all()
    if len(recentes) >= MAX_CODIGOS_POR_HORA or any(
        (agora - _com_fuso(c.criado_em)).total_seconds() < INTERVALO_SEGUNDOS for c in recentes
    ):
        return resposta

    # Só o código mais novo vale.
    codigos.filter(PasswordResetCode.usado_em.is_(None)).update(
        {PasswordResetCode.usado_em: agora}, synchronize_session=False
    )
    codigo = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        PasswordResetCode(
            user_id=user.id,
            codigo_hash=_hash_codigo(user.id, codigo),
            expira_em=agora + timedelta(minutes=VALIDADE_MINUTOS),
            criado_em=agora,
        )
    )
    db.commit()

    texto, html = _mensagem(user.nome, codigo)
    tarefas.add_task(
        correio.enviar_email,
        user.email,
        "Seu código para criar uma nova senha no LivePet",
        texto,
        html,
    )
    return resposta


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Criar nova senha usando o código recebido por e-mail",
)
def reset_password(request: Request, dados: ResetPasswordRequest, db: Session = Depends(get_db)):
    if not reset_password_limiter.is_allowed(get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Muitas tentativas. Por favor, aguarde alguns minutos.",
        )

    invalido = HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=CODIGO_INVALIDO)
    user = db.query(User).filter(User.email == dados.email.lower()).first()
    if not user:
        raise invalido

    registro = (
        db.query(PasswordResetCode)
        .filter(PasswordResetCode.user_id == user.id, PasswordResetCode.usado_em.is_(None))
        .order_by(PasswordResetCode.id.desc())
        .first()
    )
    if not registro or _com_fuso(registro.expira_em) < _agora():
        raise invalido

    este = db.query(PasswordResetCode).filter(
        PasswordResetCode.id == registro.id, PasswordResetCode.usado_em.is_(None)
    )
    # Conta a tentativa direto no banco, para palpites simultâneos não passarem do limite.
    contou = este.filter(PasswordResetCode.tentativas < MAX_TENTATIVAS).update(
        {PasswordResetCode.tentativas: PasswordResetCode.tentativas + 1},
        synchronize_session=False,
    )
    db.commit()
    if not contou or not hmac.compare_digest(
        registro.codigo_hash, _hash_codigo(user.id, dados.codigo)
    ):
        raise invalido

    if not este.update({PasswordResetCode.usado_em: _agora()}, synchronize_session=False):
        raise invalido
    user.senha_hash = get_password_hash(dados.senha)
    db.commit()
    login_account_limiter.reset(f"tutor:{user.email}")
    return {"message": "Senha alterada. Agora é só entrar com a nova senha."}
