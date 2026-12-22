"""Confere o ID token ("credential") do login com Google.

Quem confere a assinatura, a validade (exp), o público (aud) e o emissor (iss) é a biblioteca oficial
google-auth. Aqui só se acrescenta o que ela não exige: cabeçalho RS256 com chave (kid), e-mail verificado
pelo Google e com formato válido, um tempo máximo de espera e uma cópia em memória das chaves públicas do Google.
Fonte: https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
"""
import re
import threading
import time
from typing import Optional

from google.auth import exceptions as google_exceptions
from google.auth import jwt as google_jwt
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import EmailStr, TypeAdapter, ValidationError

from app.core.security import SENHA_INDISPONIVEL  # noqa: F401  (usado por quem importa deste módulo)

EMISSORES = ("accounts.google.com", "https://accounts.google.com")
ESPERA_MAXIMA_SEGUNDOS = 5
TOLERANCIA_DE_RELOGIO_SEGUNDOS = 10

_transporte = google_requests.Request()


class TokenGoogleInvalido(Exception):
    """O token não vale: assinatura, validade, público, emissor ou e-mail não conferem."""


class GoogleIndisponivel(Exception):
    """Não foi possível buscar as chaves públicas do Google agora."""


# Cópia em memória das chaves públicas do Google: evita uma ida ao Google a cada tentativa e
# permite continuar entrando se o Google oscilar. Vale pelo tempo que o Google informa (Cache-Control).
VALIDADE_PADRAO_DAS_CHAVES_SEGUNDOS = 3600
VALIDADE_MINIMA_SEGUNDOS = 60
VALIDADE_MAXIMA_SEGUNDOS = 6 * 3600
USO_MAXIMO_DA_COPIA_VELHA_SEGUNDOS = 24 * 3600
_cache = {}
_trava_do_cache = threading.Lock()
_validador_de_email = TypeAdapter(EmailStr)


def _agora() -> float:
    return time.monotonic()


def limpar_copia_das_chaves() -> None:
    with _trava_do_cache:
        _cache.clear()


def _validade_da_resposta(resposta) -> int:
    cabecalhos = getattr(resposta, "headers", None) or {}
    texto = ""
    for nome, valor in dict(cabecalhos).items():
        if str(nome).lower() == "cache-control":
            texto = str(valor)
    achado = re.search(r"max-age=(\d+)", texto)
    segundos = int(achado.group(1)) if achado else VALIDADE_PADRAO_DAS_CHAVES_SEGUNDOS
    return max(VALIDADE_MINIMA_SEGUNDOS, min(segundos, VALIDADE_MAXIMA_SEGUNDOS))


def _pedido(url, method="GET", body=None, headers=None, timeout=ESPERA_MAXIMA_SEGUNDOS, **kwargs):
    agora = _agora()
    with _trava_do_cache:
        guardado = _cache.get(url)
    if guardado and guardado["vale_ate"] > agora:
        return guardado["resposta"]
    try:
        resposta = _transporte(url, method=method, body=body, headers=headers, timeout=timeout, **kwargs)
    except google_exceptions.TransportError:
        if guardado and agora - guardado["guardado_em"] < USO_MAXIMO_DA_COPIA_VELHA_SEGUNDOS:
            return guardado["resposta"]  # Google fora do ar: segue com a última cópia boa
        raise
    if getattr(resposta, "status", None) == 200:
        with _trava_do_cache:
            _cache[url] = {
                "resposta": resposta,
                "guardado_em": agora,
                "vale_ate": agora + _validade_da_resposta(resposta),
            }
        return resposta
    if guardado and agora - guardado["guardado_em"] < USO_MAXIMO_DA_COPIA_VELHA_SEGUNDOS:
        return guardado["resposta"]
    return resposta


def conferir_credential(credential: str, client_id: str) -> dict:
    """Devolve os dados do token se ele é um ID token do Google válido para este client_id."""
    if not client_id:
        raise TokenGoogleInvalido("Sem ID de cliente configurado.")
    if credential.count(".") != 2:
        # Não é um JWT: nem vale a pena perguntar ao Google.
        raise TokenGoogleInvalido("O token não tem o formato esperado.")
    try:
        cabecalho = google_jwt.decode_header(credential)
    except Exception as erro:
        raise TokenGoogleInvalido("O cabeçalho do token não tem o formato esperado.") from erro
    if cabecalho.get("alg") != "RS256" or not cabecalho.get("kid"):
        # O Google assina com RS256 e diz qual chave usou: o resto nem vale a ida ao Google.
        raise TokenGoogleInvalido("O token não usa a assinatura esperada.")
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
    email = info.get("email")
    sub = info.get("sub")
    if not isinstance(email, str) or not isinstance(sub, str) or not email.strip() or not sub.strip():
        raise TokenGoogleInvalido("O token não traz e-mail ou identificador.")
    email = email.strip()
    if len(email) > 255 or len(sub) > 255:
        raise TokenGoogleInvalido("E-mail ou identificador grande demais.")
    try:
        _validador_de_email.validate_python(email)
    except ValidationError as erro:
        raise TokenGoogleInvalido("O e-mail do token não tem um formato válido.") from erro
    return dict(info)


def tem_senha(senha_hash) -> bool:
    return bool(senha_hash) and senha_hash != SENHA_INDISPONIVEL


def nome_para_a_conta(info: dict) -> str:
    """Nome do token, ou "Tutor" quando ele não vem (a conta exige de 2 a 150 caracteres)."""
    nome: Optional[str] = (info.get("name") or "").strip()[:150]
    return nome if len(nome) >= 2 else "Tutor"
