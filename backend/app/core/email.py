"""Envio de e-mail do LivePet.

O plano grátis do Render bloqueia as portas de SMTP, então o envio é feito por HTTPS para um
script do Google (backend/email/apps_script.gs) que dispara o e-mail pelo Gmail do projeto.
"""
import logging

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def email_configurado() -> bool:
    return bool(settings.EMAIL_WEBHOOK_URL and settings.EMAIL_WEBHOOK_TOKEN)


def enviar_email(para: str, assunto: str, texto: str, html: str) -> bool:
    """Envia um e-mail. Devolve False (e registra o motivo) se não der certo."""
    try:
        resposta = httpx.post(
            settings.EMAIL_WEBHOOK_URL,
            json={
                "token": settings.EMAIL_WEBHOOK_TOKEN,
                "para": para,
                "assunto": assunto,
                "texto": texto,
                "html": html,
            },
            timeout=20,
            follow_redirects=True,  # o Google responde com um redirecionamento
        )
        resposta.raise_for_status()
        if resposta.json().get("ok") is True:
            return True
        logger.error("Envio de e-mail recusado pelo script.")
    except Exception as erro:  # o corpo pode ter o código: não registrar
        logger.error("Falha no envio de e-mail: %s", type(erro).__name__)
    return False
