"""Consulta de CNPJ em serviço gratuito. O resultado é só um sinal para quem confere.

Solução temporária: os serviços não são oficiais. A meta é uma fonte oficial e automática.

Endereços e respostas: https://opencnpj.org/#/api e https://brasilapi.com.br/docs (lidos em 21/12/2026).
Só o CNPJ é enviado. Sócios, e-mail, telefones, rua, número, bairro e CEP são descartados.
"""
import logging
import re

import httpx

from app.clinica.config import config

logger = logging.getLogger(__name__)

PRAZO_SEGUNDOS = 5
ENDERECOS = {
    "opencnpj": "https://api.opencnpj.org/{}",
    "brasilapi": "https://brasilapi.com.br/api/cnpj/v1/{}",
}
NOMES = {"opencnpj": "OpenCNPJ", "brasilapi": "BrasilAPI"}
AVISO = "serviço gratuito e não oficial, não substitui a conferência"
ENCONTRADO = "Encontrado"
NAO_ENCONTRADO = "Não encontrado na base; conferir na Receita"
CNAE_VETERINARIA = "7500100"  # https://servicodados.ibge.gov.br/api/v2/cnae/subclasses/7500100


def _nome(valor):
    # Razão social de microempreendedor costuma trazer o CPF: não guardar.
    sem_cpf = re.sub(r"\d{3}[. ]?\d{3}[. ]?\d{3}[- ]?\d{2}", "", str(valor or ""))
    return " ".join(sem_cpf.split())[:150] or None


def _veterinaria(dados) -> bool:
    atividades = [dados.get("cnae_principal"), dados.get("cnae_fiscal")]
    atividades += [a.get("codigo") if isinstance(a, dict) else a for a in dados.get("cnaes_secundarios") or []]
    return any(re.sub(r"\D", "", str(a or "")) == CNAE_VETERINARIA for a in atividades)


def _chamar(provedor: str, cnpj: str) -> dict:
    sinal = {"fonte": provedor, "cnpj": cnpj}
    try:
        resposta = httpx.get(ENDERECOS[provedor].format(cnpj), timeout=PRAZO_SEGUNDOS)
        if resposta.status_code == 404:
            return {**sinal, "resultado": NAO_ENCONTRADO}
        if resposta.status_code == 429:
            return {**sinal, "resultado": "Muitas consultas; tentar depois"}
        if resposta.status_code != 200:
            return {**sinal, "resultado": "Sem resposta"}
        dados = resposta.json()
        return {
            **sinal,
            "resultado": ENCONTRADO,
            "situacao": dados.get("situacao_cadastral") if provedor == "opencnpj"
            else dados.get("descricao_situacao_cadastral"),
            "situacao_desde": dados.get("data_situacao_cadastral"),
            "razao_social": _nome(dados.get("razao_social")),
            "nome_fantasia": _nome(dados.get("nome_fantasia")),
            "atividade_veterinaria": _veterinaria(dados),
            # Do endereço só cidade e UF: rua, número, bairro e CEP são descartados.
            "cidade_uf": " - ".join(str(dados[p]) for p in ("municipio", "uf") if dados.get(p))[:110],
            "base_atualizada_em": dados.get("updated_at"),
        }
    except Exception as erro:  # demora ou resposta estranha nunca aprova nem recusa
        logger.warning("Consulta de CNPJ sem resposta: %s", type(erro).__name__)
        return {**sinal, "resultado": "Sem resposta"}


def consultar_cnpj(cnpj: str):
    """Devolve o sinal, ou None com a consulta desligada."""
    provedor = config.CLINICA_CNPJ_PROVEDOR.strip().lower()
    if provedor not in ENDERECOS:
        return None
    sinal = _chamar(provedor, cnpj)
    if provedor == "opencnpj" and sinal["resultado"] in ("Sem resposta", "Muitas consultas; tentar depois"):
        reserva = _chamar("brasilapi", cnpj)
        if reserva["resultado"] == ENCONTRADO:
            return reserva
    return sinal
