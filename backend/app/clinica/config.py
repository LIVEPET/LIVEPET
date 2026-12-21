"""Variáveis da conferência. Sem configurar nada: conferência ligada, consulta do CNPJ desligada e sem e-mail."""
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.config import Settings


class ConferenciaSettings(BaseSettings):
    CLINICA_CONFERENCIA_LIGADA: str = ""  # "nao" volta ao cadastro sem conferência
    CLINICA_RETENCAO_DIAS: str = ""  # apaga cadastro recusado depois de N dias; vazio = nunca

    # Consulta de CNPJ: "nao" (padrão, nenhuma chamada para fora), "opencnpj" (com BrasilAPI de
    # reserva) ou "brasilapi". Para ligar sem variável no servidor, troque só o valor desta linha,
    # e só junto com o aviso "Como usamos seus dados" na tela.
    CLINICA_CNPJ_PROVEDOR: str = "nao"
    CLINICA_CNPJ_CHAVE: str = ""  # reservada para um provedor pago
    # CRMV: sem provedor escolhido (não há API oficial). Reservadas.
    CLINICA_CRMV_PROVEDOR: str = ""
    CLINICA_CRMV_CHAVE: str = ""

    # E-mail: usa o envio dos avisos ao tutor. Precisa também dos três abaixo.
    CLINICA_EMAIL_DONA: str = ""  # recebe o aviso de cadastro novo com o link de decisão
    CLINICA_URL_API: str = ""  # endereço público da API, para montar o link de decisão
    CLINICA_URL_SITE: str = ""  # endereço do site, para o link enviado à clínica
    CLINICA_EMAIL_CONTATO: str = ""  # "se não foi você, avise em"

    model_config = SettingsConfigDict(
        env_file=Settings.model_config["env_file"],
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )


config = ConferenciaSettings()


def ligada() -> bool:
    return config.CLINICA_CONFERENCIA_LIGADA.strip().lower() not in ("nao", "não")
