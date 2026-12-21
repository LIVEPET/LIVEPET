"""E-mails da conferência, link assinado de decisão e a página que ele abre.

Desligado enquanto faltar o envio de e-mail (app/core/email.py, dos avisos ao tutor)
ou uma das variáveis CLINICA_EMAIL_DONA, CLINICA_URL_API e CLINICA_URL_SITE.
"""
import hashlib
import hmac
import logging
import re
from datetime import datetime, timedelta, timezone
from html import escape

import jwt

from app.clinica.config import config
from app.clinica.regras import texto
from app.core.config import settings

logger = logging.getLogger(__name__)

VALIDADE_DO_LINK = timedelta(days=7)
CAMINHO_DA_DECISAO = "/conferencia/decidir/"
MOTIVOS = (
    "O CNPJ informado não corresponde ao nome da clínica.",
    "Não encontramos esse número de CRMV no estado escolhido.",
    "O nome do responsável técnico não corresponde ao CRMV informado.",
    "Não encontramos o registro do estabelecimento no CRMV. Confira a situação no conselho do seu estado.",
)


def correio():
    """Módulo de envio configurado, ou None."""
    try:
        from app.core import email
    except ImportError:
        return None
    return email if email.email_configurado() else None


def avisa_por_email() -> bool:
    enderecos = (config.CLINICA_EMAIL_DONA, config.CLINICA_URL_API, config.CLINICA_URL_SITE)
    return all(e.strip() for e in enderecos) and correio() is not None


def _enviar(para: str, assunto: str, paragrafos: list, link: str) -> None:
    """Roda em segundo plano. Nada do cadastro vai para o registro."""
    envio = correio()
    if envio is None:
        return
    corpo = "\n\n".join(paragrafos)
    html = "".join(
        f"<p>{escape(p).replace(escape(link), f'<a href={chr(34)}{escape(link)}{chr(34)}>{escape(link)}</a>')}</p>"
        for p in paragrafos
    )
    if not envio.enviar_email(para, assunto, corpo, html):
        logger.warning("E-mail da conferência não saiu.")


def _chave() -> str:
    # Chave só deste link: um código de decisão nunca vale como sessão, e vice-versa.
    return hmac.new(settings.SECRET_KEY.encode(), b"clinica-conferencia", hashlib.sha256).hexdigest()


def codigo(clinic_id: int, versao: int) -> str:
    validade = datetime.now(timezone.utc) + VALIDADE_DO_LINK
    return jwt.encode({"conferencia": clinic_id, "v": versao, "exp": validade}, _chave(), algorithm="HS256")


def ler_codigo(valor: str):
    """(clinic_id, versao), ou None se o código for inválido ou vencido."""
    try:
        dados = jwt.decode(valor, _chave(), algorithms=["HS256"])
        return int(dados["conferencia"]), int(dados["v"])
    except Exception:
        return None


def avisar_dona(tarefas, clinic_id: int, versao: int, nome: str, cidade: str) -> None:
    if not avisa_por_email():
        return
    link = f"{config.CLINICA_URL_API.strip().rstrip('/')}/api/clinicas{CAMINHO_DA_DECISAO}{codigo(clinic_id, versao)}"
    onde = f" ({cidade})" if cidade else ""
    tarefas.add_task(
        _enviar,
        config.CLINICA_EMAIL_DONA.strip(),
        "Cadastro de clínica aguardando a conferência",
        [
            f"{texto(nome)}{onde} enviou o cadastro.",
            f"Para ver os dados e decidir, abra: {link}",
            "O link vale por 7 dias e serve para uma decisão. Abrir o link não decide nada.",
        ],
        link,
    )


def avisar_clinica(tarefas, para: str, nome: str, responsavel: str, aprovada: bool, motivo: str = "") -> None:
    if not avisa_por_email():
        return
    link = f"{config.CLINICA_URL_SITE.strip().rstrip('/')}/clinica/entrar"
    nome, ola = texto(nome), f"Olá, {texto(responsavel) or texto(nome)}."
    if aprovada:
        assunto = "Seu painel no LivePet está liberado"
        paragrafos = [ola, f"O cadastro de {nome} foi aprovado. Entre com o e-mail e a senha do cadastro: {link}"]
    else:
        assunto = f"Falta um ajuste no cadastro de {nome}"
        paragrafos = [ola, f"Ainda não liberamos o painel. Motivo: {motivo}", f"Entre, corrija e envie de novo: {link}"]
    contato = config.CLINICA_EMAIL_CONTATO.strip()
    if contato:
        paragrafos.append(f"Se você não fez esse cadastro, avise em {contato}.")
    tarefas.add_task(_enviar, para, assunto, paragrafos, link)


# Os mesmos passos estão em comandos.sql (um teste confere).
PASSOS = (
    "Abrir https://app.cfmv.gov.br/paginas/busca e procurar o profissional.",
    "Comparar número, UF, nome e situação do CRMV com o cadastro.",
    "Conferir o CNPJ na Receita (nome e situação): "
    "https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/cnpjreva_solicitacao.asp",
    "Conferir o registro do estabelecimento na consulta de empresas do conselho.",
    "Na dúvida, não aprovar.",
)
# Sem CNPJ não há o que ver na Receita: os passos 3 e 4 viram este.
PASSO_SEM_CNPJ = "Sem CNPJ: pular a Receita e procurar o registro do consultório na consulta de empresas do conselho."

_ESTILO = (
    "body{font-family:system-ui,sans-serif;max-width:34rem;margin:0 auto;padding:1rem;line-height:1.5;"
    "background:#fffaf3;color:#2b2119}dt{font-weight:700;margin-top:.6rem}dd{margin:0}"
    "button{font:inherit;min-height:44px;width:100%;border:0;border-radius:999px;margin-top:.8rem;color:#fff}"
    "input,select,textarea{font:inherit;width:100%;box-sizing:border-box;padding:.5rem}"
    "a{overflow-wrap:anywhere}"
    ".sim{background:#1f7a4d}.nao{background:#9c3d2e}"
)


def pagina(titulo: str, miolo: str = "") -> str:
    return (
        '<!doctype html><html lang="pt-BR"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"<title>{escape(titulo)}</title><style>{_ESTILO}</style><h1>{escape(titulo)}</h1>{miolo}</html>"
    )


def pagina_de_decisao(dados: list, aviso: str = "", sem_cnpj: bool = False) -> str:
    lista = "".join(f"<dt>{escape(r)}</dt><dd>{escape(str(v))}</dd>" for r, v in dados if v not in (None, ""))
    opcoes = "".join(f"<option>{escape(m)}</option>" for m in MOTIVOS)
    erro = f"<p><strong>{escape(aviso)}</strong></p>" if aviso else ""
    passos = "".join(
        "<li>" + re.sub(r"(https://[^ ]+)", r'<a href="\1" rel="noreferrer">\1</a>', escape(p)) + "</li>"
        for p in (PASSOS[:2] + (PASSO_SEM_CNPJ,) + PASSOS[4:] if sem_cnpj else PASSOS)
    )
    return pagina(
        "Conferir cadastro de clínica",
        f"{erro}<dl>{lista}</dl>"
        f"<h2>Antes de aprovar</h2><ol>{passos}</ol>"
        '<form method="post"><label>Digite o CRMV que você viu no site do CFMV'
        '<input name="crmv_visto" required autocomplete="off" placeholder="CRMV-UF 00000"></label>'
        '<button class="sim" name="acao" value="aprovar">Aprovar</button></form>'
        '<form method="post"><h2>Recusar</h2>'
        f'<label>Motivo pronto<select name="motivo"><option value="">Escolha</option>{opcoes}</select></label>'
        '<label>Ou escreva (a clínica vai ler)<textarea name="outro" maxlength="500" rows="3"></textarea></label>'
        '<button class="nao" name="acao" value="recusar">Recusar</button></form>',
    )


class EsconderCodigo(logging.Filter):
    """Tira o código do link do registro de acesso."""

    def filter(self, registro):
        args = registro.args
        if isinstance(args, tuple) and len(args) > 2 and CAMINHO_DA_DECISAO in str(args[2]):
            caminho = str(args[2]).split(CAMINHO_DA_DECISAO)[0] + CAMINHO_DA_DECISAO + "..."
            registro.args = args[:2] + (caminho,) + args[3:]
        return True


logging.getLogger("uvicorn.access").addFilter(EsconderCodigo())
