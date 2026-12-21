"""Regras dos campos do cadastro (mesmas da tela, conferidas também no servidor)."""
import re

UFS = frozenset(
    "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split()
)

FALTA = "Falta preencher este campo."
FALTA_CNPJ = 'Informe o CNPJ ou escolha "Sou pessoa física, sem CNPJ".'
CNPJ_ERRADO = "Esse CNPJ não fechou. Confira as 14 posições, inclusive as letras, se houver."
CRMV_SEM_UF = "Escolha o estado do CRMV."
CRMV_ERRADO = "Digite só o número do CRMV. Exemplo: estado SP, número 12345."
TELEFONE_ERRADO = "Confira o telefone, com DDD."

_PESOS_1 = (5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2)
_PESOS_2 = (6,) + _PESOS_1


def texto(valor) -> str:
    """Sem espaços sobrando nem quebra de linha."""
    return " ".join(str(valor or "").split())


def limpar_cnpj(valor) -> str:
    return re.sub(r"[.\-/\s]", "", str(valor or "")).upper()


def _digito(base: str, pesos) -> str:
    # Módulo 11; cada posição vale o código ASCII menos 48 (CNPJ com letras).
    resto = sum((ord(c) - 48) * p for c, p in zip(base, pesos)) % 11
    return str(0 if resto < 2 else 11 - resto)


def cnpj_valido(cnpj: str) -> bool:
    if not re.fullmatch(r"[0-9A-Z]{12}[0-9]{2}", cnpj) or len(set(cnpj)) == 1:
        return False
    primeiro = _digito(cnpj[:12], _PESOS_1)
    return cnpj[12:] == primeiro + _digito(cnpj[:12] + primeiro, _PESOS_2)


def crmv_confere(visto, cadastrado) -> bool:
    """O CRMV que a pessoa viu no CFMV é o do cadastro? Ignora caixa, espaços e pontuação."""
    def chave(valor):
        return re.sub(r"[\s\-/.]", "", str(valor or "")).upper().removeprefix("CRMV")

    return bool(chave(visto)) and chave(visto) == chave(cadastrado)


def _telefone_valido(valor: str) -> bool:
    digitos = re.sub(r"\D", "", valor)
    if len(digitos) in (12, 13) and digitos.startswith("55"):
        digitos = digitos[2:]
    return len(digitos) in (10, 11)


def validar(dados) -> tuple[dict, dict]:
    """Confere o cadastro completo. Devolve (campos limpos, {campo: texto do erro})."""
    erros = {}
    limpo = {
        campo: texto(getattr(dados, campo, None))
        for campo in ("nome", "cidade", "uf", "responsavel_nome", "crmv", "telefone")
    }
    limpo["uf"] = limpo["uf"].upper()
    limpo["sem_cnpj"] = getattr(dados, "sem_cnpj", None) is True

    for campo in ("nome", "cidade", "responsavel_nome"):
        if len(limpo[campo]) < 2:
            erros[campo] = FALTA
    if limpo["uf"] not in UFS:
        erros["uf"] = FALTA

    cnpj = limpar_cnpj(getattr(dados, "cnpj", None))
    if limpo["sem_cnpj"]:
        cnpj = ""
    elif not cnpj:
        erros["cnpj"] = FALTA_CNPJ
    elif not cnpj_valido(cnpj):
        erros["cnpj"] = CNPJ_ERRADO
    limpo["cnpj"] = cnpj or None

    partes = re.fullmatch(r"CRMV-([A-Z]{2}) (\d{1,8})", limpo["crmv"].upper())
    if not limpo["crmv"]:
        erros["crmv"] = FALTA
    elif partes and partes[1] in UFS:
        limpo["crmv"] = limpo["crmv"].upper()
    elif re.fullmatch(r"CRMV-? *\d*", limpo["crmv"].upper()):
        erros["crmv"] = CRMV_SEM_UF
    else:
        erros["crmv"] = CRMV_ERRADO

    if not limpo["telefone"]:
        erros["telefone"] = FALTA
    elif not _telefone_valido(limpo["telefone"]):
        erros["telefone"] = TELEFONE_ERRADO
    return limpo, erros
