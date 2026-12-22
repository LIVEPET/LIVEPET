"""Confere o ID token ("credential") do login com Google.

Quem confere a assinatura, a validade (exp), o público (aud) e o emissor (iss) é a biblioteca oficial
google-auth. Aqui só se acrescenta o que ela não exige: e-mail verificado pelo Google e um tempo
máximo de espera pelas chaves públicas do Google.
Fonte: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
"""
from typing import Optional

from google.auth import exceptions as google_exceptions
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

EMISSORES = ("accounts.google.com", "https://accounts.google.com")
ESPERA_MAXIMA_SEGUNDOS = 5
TOLERANCIA_DE_RELOGIO_SEGUNDOS = 10

# Valor guardado no lugar do hash quando a conta nasce pelo Google. Não é um hash de bcrypt, então
# nenhuma senha confere com ele (verify_password devolve False) e ele não é uma "senha falsa" sorteada.
SENHA_INDISPONIVEL = "!conta-criada-pelo-google"

_transporte = google_requests.Request()


class TokenGoogleInvalido(Exception):
    """O token não vale: assinatura, validade, público, emissor ou e-mail não conferem."""


class GoogleIndisponivel(Exception):
    """Não foi possível buscar as chaves públicas do Google agora."""


def _pedido(url, method="GET", body=None, headers=None, timeout=ESPERA_MAXIMA_SEGUNDOS, **kwargs):
    return _transporte(url, method=method, body=body, headers=headers, timeout=timeout, **kwargs)


def conferir_credential(credential: str, client_id: str) -> dict:
    """Devolve os dados do token se ele é um ID token do Google válido para este client_id."""
    if not client_id:
        raise TokenGoogleInvalido("Sem ID de cliente configurado.")
    if credential.count(".") != 2:
        # Não é um JWT: nem vale a pena perguntar ao Google.
        raise TokenGoogleInvalido("O token não tem o formato esperado.")
    try:
        info = id_token.verify_oauth2_token(
            credential,
            _pedido,
            client_id,
            clock_skew_in_seconds=TOLERANCIA_DE_RELOGIO_SEGUNDOS,
        )
    except google_exceptions.TransportError as erro:
        raise GoogleIndisponivel(str(erro)) from erro
    except (ValueError, google_exceptions.GoogleAuthError) as erro:
        raise TokenGoogleInvalido(str(erro)) from erro
    except Exception as erro:  # chave desconhecida, token malformado e afins: nunca vira conta
        raise TokenGoogleInvalido(str(erro)) from erro

    # A biblioteca já conferiu aud e iss; repetir é barato e protege de uma troca de versão dela.
    if info.get("aud") != client_id or info.get("iss") not in EMISSORES:
        raise TokenGoogleInvalido("Público ou emissor do token não conferem.")
    if info.get("email_verified") not in (True, "true"):
        raise TokenGoogleInvalido("O Google não confirmou este e-mail.")
    email = (info.get("email") or "").strip()
    if not email or not info.get("sub"):
        raise TokenGoogleInvalido("O token não traz e-mail ou identificador.")
    return dict(info)


def tem_senha(senha_hash) -> bool:
    return bool(senha_hash) and senha_hash != SENHA_INDISPONIVEL


def nome_para_a_conta(info: dict) -> str:
    """Nome do token, ou "Tutor" quando ele não vem (a conta exige de 2 a 150 caracteres)."""
    nome: Optional[str] = (info.get("name") or "").strip()[:150]
    return nome if len(nome) >= 2 else "Tutor"
