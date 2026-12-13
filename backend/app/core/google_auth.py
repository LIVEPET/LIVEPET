"""Entrada com Google: confere o token que o botão oficial do Google entrega à tela.

Fica desligada enquanto GOOGLE_CLIENT_ID não estiver definido. O token nunca é
gravado nem escrito em log.
"""
import logging
from typing import Any, Mapping

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection, Engine

from app.core.config import settings

logger = logging.getLogger(__name__)

EMISSORES_GOOGLE = ("accounts.google.com", "https://accounts.google.com")
# Contas criadas pelo Google não têm senha do LivePet: este valor nunca confere no bcrypt.
SENHA_SEM_USO = "!google"
INDICE_GOOGLE_SUB = "ux_users_google_sub"
TEMPO_LIMITE_GOOGLE = 5  # segundos para buscar as chaves públicas do Google


class GoogleIndisponivel(Exception):
    """Não foi possível falar com o Google para conferir o token."""


class TokenGoogleInvalido(Exception):
    """O token não é do Google, não é deste site, venceu ou não serve para entrar."""


def google_ativo() -> bool:
    return bool((settings.GOOGLE_CLIENT_ID or "").strip())


def _conferir_assinatura(credential: str, client_id: str) -> Mapping[str, Any]:
    from google.auth import exceptions as google_exceptions
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    transporte = google_requests.Request()

    def pedido(url, method="GET", **kwargs):
        kwargs.setdefault("timeout", TEMPO_LIMITE_GOOGLE)
        return transporte(url, method=method, **kwargs)

    try:
        return id_token.verify_oauth2_token(credential, pedido, client_id)
    except google_exceptions.TransportError as exc:
        raise GoogleIndisponivel() from exc
    except Exception as exc:  # assinatura, validade, destinatário ou emissor
        raise TokenGoogleInvalido() from exc


def verificar_token_google(credential: str) -> dict:
    """Devolve {sub, email, nome} de um token válido do Google para este site."""
    client_id = (settings.GOOGLE_CLIENT_ID or "").strip()
    if not client_id:
        raise TokenGoogleInvalido()

    dados = _conferir_assinatura(credential, client_id)

    destinatario = dados.get("aud")
    if isinstance(destinatario, (list, tuple)):
        destinatario_ok = list(destinatario) == [client_id]
    else:
        destinatario_ok = destinatario == client_id
    if not destinatario_ok:
        raise TokenGoogleInvalido()
    if dados.get("iss") not in EMISSORES_GOOGLE:
        raise TokenGoogleInvalido()
    if dados.get("email_verified") is not True:
        raise TokenGoogleInvalido()

    sub = dados.get("sub")
    email = dados.get("email")
    if not isinstance(sub, str) or not sub.strip() or len(sub) > 64:
        raise TokenGoogleInvalido()
    if not isinstance(email, str) or len(email) > 255:
        raise TokenGoogleInvalido()
    try:
        validate_email(email, check_deliverability=False)
    except EmailNotValidError as exc:
        raise TokenGoogleInvalido() from exc

    nome = dados.get("name")
    return {
        "sub": sub.strip(),
        "email": email.strip().lower(),
        "nome": nome.strip() if isinstance(nome, str) else "",
    }


def garantir_indice_google_sub(engine: Engine) -> None:
    """Cria o índice único de users.google_sub, se ainda não existir."""
    with engine.begin() as conn:
        conn.execute(
            text(f"CREATE UNIQUE INDEX IF NOT EXISTS {INDICE_GOOGLE_SUB} ON users (google_sub)")
        )


def banco_pronto_para_google(conn: Connection) -> bool:
    """Só libera a entrada com Google quando a coluna e o índice único existem no banco."""
    inspector = inspect(conn)
    if "users" not in inspector.get_table_names():
        return False
    colunas = {c["name"] for c in inspector.get_columns("users")}
    if "google_sub" not in colunas:
        return False
    for indice in inspector.get_indexes("users"):
        if indice.get("unique") and list(indice.get("column_names") or []) == ["google_sub"]:
            return True
    for regra in inspector.get_unique_constraints("users"):
        if list(regra.get("column_names") or []) == ["google_sub"]:
            return True
    return False
