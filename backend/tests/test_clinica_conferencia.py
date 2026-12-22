"""Conferência do cadastro da clínica. Só dados falsos; nenhuma chamada para fora.

Roda em SQLite ou, com CLINIC_TEST_DATABASE_URL, num esquema descartável de PostgreSQL.
"""
import json
import logging
import os
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from functools import partial
from pathlib import Path
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateSchema, DropSchema

from app.api.routers import clinicas
from app.clinica import consulta, mensagens, servico
from app.clinica.config import ConferenciaSettings, config, ligada
from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.clinic import Clinic
from app.models.clinica_conferencia import ClinicaConferencia
from app.models.user import User

CADASTRO = dict(
    nome="Clínica Teste", email="nova@example.com", senha="senha123",
    sem_cnpj=False, cnpj="12.ABC.345/01DE-35", cidade="Goiânia", uf="GO",
    responsavel_nome="Ana Teste", crmv="CRMV-GO 12345", telefone="(62) 90000-0000",
)
# O que a tela de hoje envia: nenhum campo novo.
TELA_ANTIGA = dict(nome="Clínica Antiga", email="velha@example.com", senha="senha123", crmv="SP-1")
ABERTAS = {
    "register_clinic", "login_clinic", "get_current_clinic_profile", "get_clinic_profile_alias",
    "get_clinic_species", "list_public_clinics", "get_public_clinic_details",
    "get_public_clinic_veterinarios", "corrigir_cadastro", "ver_cadastro_para_decidir",
    "decidir_cadastro_pelo_link",
}
SO_DA_CLINICA = {"email", "cnpj", "sem_cnpj", "cidade", "uf", "responsavel_nome", "conferencia"}


def _novo_engine():
    url = os.getenv("CLINIC_TEST_DATABASE_URL", "sqlite://")
    opcoes = {"poolclass": StaticPool, "connect_args": {"check_same_thread": False}} if url == "sqlite://" else {}
    engine = create_engine(url, **opcoes)
    esquema = "test_conf_" + uuid4().hex if engine.dialect.name == "postgresql" else None
    if esquema:
        with engine.begin() as conexao:
            conexao.execute(CreateSchema(esquema))
        engine = engine.execution_options(schema_translate_map={None: esquema})
    return engine, esquema


def _descartar(engine, esquema):
    Base.metadata.drop_all(engine)
    if esquema:
        with engine.begin() as conexao:
            conexao.execute(DropSchema(esquema))
    engine.dispose()


@pytest.fixture(autouse=True)
def variaveis(monkeypatch):
    """Conferência ligada, sem consulta e sem e-mail: o padrão de quem não configurou nada."""
    for nome in ConferenciaSettings.model_fields:
        monkeypatch.setattr(config, nome, "")
    servico.reenvio_limiter.requests.clear()

    def proibido(*args, **kwargs):
        raise AssertionError("chamada para fora durante o teste")

    monkeypatch.setattr(consulta.httpx, "get", proibido)


@pytest.fixture
def banco():
    engine, esquema = _novo_engine()
    Base.metadata.create_all(engine)

    def trocar():
        with Session(engine) as db:
            yield db

    anteriores = dict(app.dependency_overrides)
    app.dependency_overrides[get_db] = trocar
    try:
        yield engine
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(anteriores)
        _descartar(engine, esquema)


@pytest.fixture
def client(banco):
    with_client = TestClient(app)
    yield with_client
    with_client.close()


class CorreioFalso:
    def __init__(self):
        self.enviados = []

    def enviar_email(self, para, assunto, texto, html):
        self.enviados.append(dict(para=para, assunto=assunto, texto=texto, html=html))
        return True


@pytest.fixture
def correio(monkeypatch):
    falso = CorreioFalso()
    monkeypatch.setattr(mensagens, "correio", lambda: falso)
    monkeypatch.setattr(config, "CLINICA_EMAIL_DONA", "dona@example.com")
    monkeypatch.setattr(config, "CLINICA_URL_API", "http://api.test/")
    monkeypatch.setattr(config, "CLINICA_URL_SITE", "http://site.test")
    return falso


def cadastrar(client, base=CADASTRO, **mudar):
    return client.post("/api/clinicas/register", json={**base, **mudar})


def entrar(client, email=CADASTRO["email"]):
    resposta = client.post("/api/clinicas/login", json={"email": email, "senha": "senha123"})
    assert resposta.status_code == 200, resposta.text
    return {"Authorization": "Bearer " + resposta.json()["access_token"]}


def decidir(engine, clinic_id, aprovar=True, motivo="Motivo de teste."):
    with Session(engine) as db:
        versao = db.get(ClinicaConferencia, clinic_id).versao
        assert servico.decidir(db, clinic_id, versao, aprovar, motivo, db.get(Clinic, clinic_id).crmv)


def registro(engine, clinic_id):
    with Session(engine) as db:
        return db.get(ClinicaConferencia, clinic_id)


def test_sem_configurar_nada_a_conferencia_fica_ligada(monkeypatch):
    monkeypatch.delenv("CLINICA_CONFERENCIA_LIGADA", raising=False)
    assert ConferenciaSettings(_env_file=None).CLINICA_CONFERENCIA_LIGADA == ""
    assert ligada()


def test_cadastro_novo_fica_aguardando_e_ve_o_proprio_cadastro(client):
    resposta = cadastrar(client)
    assert resposta.status_code == 201, resposta.text
    dados = resposta.json()
    assert dados["conferencia"]["situacao"] == "aguardando"
    assert dados["conferencia"]["avisa_por_email"] is False
    assert dados["cnpj"] == "12ABC34501DE35"
    assert dados["endereco"] == "Goiânia - GO"
    assert (dados["cidade"], dados["uf"], dados["responsavel_nome"], dados["sem_cnpj"]) == (
        "Goiânia", "GO", "Ana Teste", False)
    assert json.loads(dados["equipe"]) == [
        {"name": "Ana Teste", "role": "Responsável técnico", "crmv": "CRMV-GO 12345"}]

    sessao = entrar(client)
    for rota in ("/api/clinicas/me", "/api/clinicas/perfil", "/api/v1/clinicas/perfil", "/clinicas/perfil"):
        resposta = client.get(rota, headers=sessao)
        assert resposta.status_code == 200, rota
        assert resposta.json()["conferencia"]["situacao"] == "aguardando"


def test_endereco_informado_nao_e_trocado(client):
    assert cadastrar(client, endereco="Rua Um, 10").json()["endereco"] == "Rua Um, 10"


def _rotas_do_painel():
    for rota in clinicas.router.routes:
        caminho = re.sub(r"\{[^}]+\}", "1", rota.path)
        for metodo in rota.methods:
            yield metodo, caminho, rota.endpoint.__name__


def test_toda_rota_do_painel_trava_quem_nao_foi_aprovado(client, banco):
    """Rota nova em clinicas.py falha aqui se abrir sem a trava."""
    clinic_id = cadastrar(client).json()["id"]
    sessao = entrar(client)
    assert {r.__name__ for r in clinicas._SEM_TRAVA} == ABERTAS

    travadas = [(m, c) for m, c, nome in _rotas_do_painel() if nome not in ABERTAS]
    assert len(travadas) >= 25
    for situacao in ("aguardando", "recusada"):
        if situacao == "recusada":
            decidir(banco, clinic_id, aprovar=False)
        for metodo, caminho in travadas:
            resposta = client.request(metodo, "/api/clinicas" + caminho, headers=sessao)
            assert resposta.status_code == 403, (situacao, metodo, caminho, resposta.status_code)
    for metodo, caminho in travadas:
        assert client.request(metodo, "/api/clinicas" + caminho).status_code == 401, (metodo, caminho)
    for prefixo in ("/api/v1/clinicas", "/clinicas"):
        assert client.get(prefixo + "/pacientes", headers=sessao).status_code == 403

    with Session(banco) as db:
        db.get(ClinicaConferencia, clinic_id).situacao = "aprovada"
        db.commit()
    for caminho in ("/pacientes", "/atendimentos", "/veterinarios", "/solicitacoes-vinculo"):
        assert client.get("/api/clinicas" + caminho, headers=sessao).status_code == 200


def test_sessao_de_clinica_so_e_usada_no_arquivo_travado():
    pasta = Path(clinicas.__file__).resolve().parents[2]
    usam = {
        arquivo.relative_to(pasta).as_posix()
        for arquivo in pasta.rglob("*.py")
        if "get_current_clinic" in arquivo.read_text(encoding="utf-8")
    }
    assert usam == {"api/deps.py", "api/routers/clinicas.py"}


def test_tela_antiga_cadastra_mas_tambem_aguarda(client):
    resposta = cadastrar(client, base=TELA_ANTIGA)
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["conferencia"]["situacao"] == "aguardando"
    assert resposta.json()["crmv"] == "SP-1"


def test_conferencia_desligada_nao_barra_nada(client, banco, monkeypatch):
    monkeypatch.setattr(config, "CLINICA_CONFERENCIA_LIGADA", "nao")
    resposta = cadastrar(client, cnpj="1", crmv="qualquer", telefone="2", uf="ZZ", cidade="")
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["conferencia"]["situacao"] == "aprovada"
    assert client.get("/api/clinicas/pacientes", headers=entrar(client)).status_code == 200


def test_desligar_depois_nao_aprova_quem_ja_aguardava(client, monkeypatch):
    cadastrar(client)
    monkeypatch.setattr(config, "CLINICA_CONFERENCIA_LIGADA", "nao")
    assert client.get("/api/clinicas/pacientes", headers=entrar(client)).status_code == 403


def test_desligar_depois_nao_aprova_quem_foi_recusado_e_reenvia(client, banco, monkeypatch):
    clinic_id = cadastrar(client).json()["id"]
    decidir(banco, clinic_id, aprovar=False)
    monkeypatch.setattr(config, "CLINICA_CONFERENCIA_LIGADA", "nao")
    sessao = entrar(client)
    assert client.get("/api/clinicas/pacientes", headers=sessao).status_code == 403
    corpo = {k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}
    assert client.put("/api/clinicas/cadastro", json=corpo, headers=sessao).status_code == 200
    assert registro(banco, clinic_id).situacao == "aguardando"
    assert client.get("/api/clinicas/pacientes", headers=sessao).status_code == 403


@pytest.mark.parametrize("mudar, campo", [
    (dict(nome="A" * 2, cidade=""), "cidade"),
    (dict(uf="ZZ"), "uf"),
    (dict(responsavel_nome=" "), "responsavel_nome"),
    (dict(cnpj="12.ABC.345/01DE-36"), "cnpj"),
    (dict(cnpj=None), "cnpj"),
    (dict(cnpj="00.000.000/0000-00"), "cnpj"),
    (dict(crmv="12345"), "crmv"),
    (dict(crmv="CRMV-XX 12345"), "crmv"),
    (dict(telefone="123"), "telefone"),
])
def test_campo_errado_diz_qual_e(client, banco, mudar, campo):
    resposta = cadastrar(client, **mudar)
    assert resposta.status_code == 422, resposta.text
    erros = {e["loc"][-1]: e["msg"] for e in resposta.json()["detail"]}
    assert set(erros) == {campo}
    assert erros[campo].startswith("Value error, ")
    with Session(banco) as db:
        assert db.query(Clinic).count() == 0


@pytest.mark.parametrize("mudar, gravado", [
    (dict(cnpj="11.222.333/0001-81"), "11222333000181"),
    (dict(cnpj="12abc34501de35"), "12ABC34501DE35"),
    (dict(sem_cnpj=True, cnpj=None), None),
    (dict(sem_cnpj=True, cnpj="lixo"), None),
])
def test_cnpj_com_letras_so_numeros_ou_sem_cnpj(client, mudar, gravado):
    resposta = cadastrar(client, **mudar)
    assert resposta.status_code == 201, resposta.text
    assert resposta.json()["cnpj"] == gravado


def test_publico_so_mostra_aprovada_e_sem_dados_internos(client, banco):
    with Session(banco) as db:  # anterior à conferência: sem linha
        db.add(Clinic(id=50, nome="Clínica de Antes", email="antes@example.com", senha_hash="x", cnpj="1"))
        db.commit()
    clinic_id = cadastrar(client).json()["id"]

    def publicas():
        return {c["id"]: c for c in client.get("/api/clinicas/publicas").json()}

    assert set(publicas()) == {50}
    assert client.get("/api/clinicas/publicas?q=teste").json() == []
    assert client.get(f"/api/clinicas/publicas/{clinic_id}").status_code == 404
    assert client.get(f"/api/clinicas/publicas/{clinic_id}/veterinarios").status_code == 404
    assert client.get("/api/v1/stats").json()["clinicas"] == 1

    decidir(banco, clinic_id)
    vet = dict(nome="Vet Teste", crmv="CRMV-GO 1", email="vet@example.com", telefone="62900000000")
    assert client.post("/api/clinicas/veterinarios", json=vet, headers=entrar(client)).status_code == 201

    assert set(publicas()) == {50, clinic_id}
    assert client.get("/api/v1/stats").json()["clinicas"] == 2
    detalhe = client.get(f"/api/clinicas/publicas/{clinic_id}").json()
    for dados in (detalhe, publicas()[50], publicas()[clinic_id]):
        assert not SO_DA_CLINICA & set(dados)
    veterinarios = client.get(f"/api/clinicas/publicas/{clinic_id}/veterinarios").json()
    assert veterinarios[0]["nome"] == "Vet Teste" and "email" not in veterinarios[0]


def test_corrigir_e_reenviar(client, banco):
    clinic_id = cadastrar(client).json()["id"]
    sessao = entrar(client)
    decidir(banco, clinic_id, aprovar=False, motivo="CRMV não encontrado.")
    conferencia = client.get("/api/clinicas/perfil", headers=sessao).json()["conferencia"]
    assert (conferencia["situacao"], conferencia["motivo"]) == ("recusada", "CRMV não encontrado.")

    campos = {k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}
    corrigido = {**campos, "crmv": "CRMV-SP 999", "cidade": "Santos", "uf": "SP"}
    resposta = client.put("/api/clinicas/cadastro", json=corrigido, headers=sessao)
    assert resposta.status_code == 200, resposta.text
    dados = resposta.json()
    assert dados["conferencia"]["situacao"] == "aguardando" and dados["conferencia"]["motivo"] is None
    assert dados["crmv"] == "CRMV-SP 999" and dados["endereco"] == "Santos - SP"
    assert json.loads(dados["equipe"])[0]["crmv"] == "CRMV-SP 999"
    assert registro(banco, clinic_id).versao == 2

    # erro de preenchimento não gasta tentativa; a quarta correção válida em seguida espera
    for _ in range(5):
        errado = client.put("/api/clinicas/cadastro", json={**corrigido, "uf": ""}, headers=sessao)
        assert errado.status_code == 422
    for esperado in (200, 200, 429):
        resposta = client.put("/api/clinicas/cadastro", json=corrigido, headers=sessao)
        assert resposta.status_code == esperado
    assert resposta.headers["retry-after"] == "3600"

    decidir(banco, clinic_id)
    assert client.put("/api/clinicas/cadastro", json=corrigido, headers=sessao).status_code == 409
    assert client.put("/api/clinicas/cadastro", json=corrigido).status_code == 401


def _link(correio):
    return re.search(r"http://api\.test(/api/clinicas/conferencia/decidir/\S+)", correio.enviados[0]["texto"])[1]


def test_link_de_decisao(client, banco, correio, monkeypatch):
    monkeypatch.setattr(config, "CLINICA_EMAIL_CONTATO", "contato@example.com")
    resposta = cadastrar(client, nome="Clínica <b>Teste</b>")
    clinic_id = resposta.json()["id"]
    assert resposta.json()["conferencia"]["avisa_por_email"] is True
    assert [e["para"] for e in correio.enviados] == ["dona@example.com"]
    assert "<b>Teste</b>" not in correio.enviados[0]["html"]
    link = _link(correio)

    pagina = client.get(link)
    assert pagina.status_code == 200 and "Ana Teste" in pagina.text
    assert "<b>Teste</b>" not in pagina.text
    assert pagina.headers["cache-control"] == "no-store"
    assert pagina.headers["referrer-policy"] == "no-referrer"
    assert registro(banco, clinic_id).situacao == "aguardando"

    assert client.post(link).status_code == 422
    assert client.post(link, data={"acao": "recusar"}).status_code == 422
    assert registro(banco, clinic_id).situacao == "aguardando"

    assert "Digite o CRMV que você viu no site do CFMV" in pagina.text
    for passo in mensagens.PASSOS:
        assert passo.split(": https")[0].split(" https")[0] in pagina.text
    for visto in ("", "CRMV-GO 12346", "CRMV-SP 12345", "12345"):
        recusa = client.post(link, data={"acao": "aprovar", "crmv_visto": visto})
        assert recusa.status_code == 422 and "Nada mudou" in recusa.text, visto
    assert registro(banco, clinic_id).situacao == "aguardando" and len(correio.enviados) == 1

    assert client.post(link, data={"acao": "aprovar", "crmv_visto": "crmv go-12345"}).status_code == 200
    assert registro(banco, clinic_id).situacao == "aprovada"
    aviso = correio.enviados[-1]
    assert aviso["para"] == "nova@example.com" and "liberado" in aviso["assunto"]
    assert "http://site.test/clinica/entrar" in aviso["texto"] and "contato@example.com" in aviso["texto"]

    assert client.post(link, data={"acao": "recusar", "outro": "tarde"}).status_code == 410
    assert client.get(link).status_code == 410
    assert registro(banco, clinic_id).situacao == "aprovada"


def test_recusa_pelo_link_avisa_o_motivo(client, banco, correio):
    clinic_id = cadastrar(client).json()["id"]
    dados = {"acao": "recusar", "motivo": mensagens.MOTIVOS[0], "outro": "Falta o registro da clínica."}
    assert client.post(_link(correio), data=dados).status_code == 200
    assert registro(banco, clinic_id).motivo == "Falta o registro da clínica."
    assert "Falta o registro da clínica." in correio.enviados[-1]["texto"]
    assert "Se você não fez" not in correio.enviados[-1]["texto"]  # sem e-mail de contato


def test_link_nao_vale_como_sessao_nem_depois_de_vencer_ou_mudar(client, banco, correio, monkeypatch):
    clinic_id = cadastrar(client).json()["id"]
    link = _link(correio)
    codigo = link.rsplit("/", 1)[1]
    como_sessao = {"Authorization": "Bearer " + codigo}
    assert client.get("/api/clinicas/perfil", headers=como_sessao).status_code == 401
    assert client.get("/api/v1/auth/me", headers=como_sessao).status_code == 401

    sessao_de_clinica = create_access_token(subject=clinic_id, role="clinic")
    assert client.get(f"/api/clinicas/conferencia/decidir/{sessao_de_clinica}").status_code == 410
    assert client.get("/api/clinicas/conferencia/decidir/inventado").status_code == 410

    monkeypatch.setattr(mensagens, "VALIDADE_DO_LINK", timedelta(seconds=-5))
    vencido = f"/api/clinicas/conferencia/decidir/{mensagens.codigo(clinic_id, 1)}"
    assert client.post(vencido, data={"acao": "aprovar"}).status_code == 410

    campos = {k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}
    assert client.put("/api/clinicas/cadastro", json=campos, headers=entrar(client)).status_code == 200
    assert client.post(link, data={"acao": "aprovar"}).status_code == 410
    assert registro(banco, clinic_id).situacao == "aguardando"


def test_sem_envio_configurado_nada_sai(client, monkeypatch):
    falso = CorreioFalso()
    monkeypatch.setattr(mensagens, "correio", lambda: falso)  # envio pronto, variáveis vazias
    assert cadastrar(client).json()["conferencia"]["avisa_por_email"] is False
    assert falso.enviados == []


def test_codigo_do_link_nao_aparece_no_registro_de_acesso():
    registro_de_acesso = logging.LogRecord(
        "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d',
        ("1.1.1.1", "GET", "/api/clinicas/conferencia/decidir/segredo", "1.1", 200), None)
    assert mensagens.EsconderCodigo().filter(registro_de_acesso)
    assert "segredo" not in registro_de_acesso.getMessage()


class RespostaFalsa:
    def __init__(self, codigo, dados=None):
        self.status_code, self.dados = codigo, dados

    def json(self):
        return self.dados


def _provedor_falso(monkeypatch, *respostas):
    chamadas, fila = [], list(respostas)

    def get(url, **opcoes):
        chamadas.append((url, opcoes))
        resposta = fila.pop(0)
        if isinstance(resposta, Exception):
            raise resposta
        return resposta

    monkeypatch.setattr(consulta.httpx, "get", get)
    return chamadas


PADRAO_DO_PROVEDOR = ConferenciaSettings.model_fields["CLINICA_CNPJ_PROVEDOR"].default
ENCONTRADA = dict(situacao_cadastral="Ativa", updated_at="2026-12-01")
LIGADA = "opencnpj"  # os testes da consulta ligam aqui, com provedor simulado


def test_sem_variavel_vale_o_padrao_do_codigo(client, banco, monkeypatch):
    """Ligar ou desligar é trocar uma linha em config.py: este teste serve para os dois valores."""
    monkeypatch.delenv("CLINICA_CNPJ_PROVEDOR", raising=False)
    assert ConferenciaSettings(_env_file=None).CLINICA_CNPJ_PROVEDOR == PADRAO_DO_PROVEDOR
    assert PADRAO_DO_PROVEDOR in ("nao", "opencnpj")
    monkeypatch.setenv("CLINICA_CNPJ_PROVEDOR", "")
    assert ConferenciaSettings(_env_file=None).CLINICA_CNPJ_PROVEDOR == ""
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", PADRAO_DO_PROVEDOR)
    chamadas = _provedor_falso(monkeypatch, RespostaFalsa(200, ENCONTRADA))
    cadastrar(client)
    assert len(chamadas) == (0 if PADRAO_DO_PROVEDOR == "nao" else 1)


@pytest.mark.parametrize("valor", ["nao", "NAO", "não", ""])
def test_variavel_desliga_a_consulta(client, banco, monkeypatch, valor):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", valor)
    chamadas = _provedor_falso(monkeypatch)
    clinic_id = cadastrar(client).json()["id"]
    assert chamadas == [] and registro(banco, clinic_id).sinal_cnpj is None


def test_sem_cnpj_nao_chama_ninguem(client, banco, monkeypatch):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    chamadas = _provedor_falso(monkeypatch)
    clinic_id = cadastrar(client, sem_cnpj=True, cnpj=None).json()["id"]
    assert chamadas == [] and registro(banco, clinic_id).sinal_cnpj is None


@pytest.mark.parametrize("respostas", [
    ("demora", "demora"),
    (404,),
    (429, 503),
    (500, 404),
])
def test_falha_demora_ou_nao_encontrado_nao_decidem_nada(client, banco, monkeypatch, respostas):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    chamadas = _provedor_falso(monkeypatch, *(
        consulta.httpx.ReadTimeout("demorou") if r == "demora" else RespostaFalsa(r) for r in respostas))
    clinic_id = cadastrar(client).json()["id"]
    assert len(chamadas) == len(respostas)
    linha = registro(banco, clinic_id)
    assert (linha.situacao, linha.decidido_em, linha.motivo) == ("aguardando", None, None)
    assert consulta.AVISO in servico.resumo_do_sinal(linha.sinal_cnpj)


def test_sinal_mostra_fonte_data_da_base_e_aviso(client, banco, monkeypatch, correio):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    _provedor_falso(monkeypatch, RespostaFalsa(200, ENCONTRADA))
    cadastrar(client)
    pagina = client.get(_link(correio)).text
    assert "fonte OpenCNPJ, data da base 2026-12-01" in pagina
    assert "serviço gratuito e não oficial, não substitui a conferência" in pagina


def test_reenviar_nao_repete_a_consulta_ja_respondida(client, banco, monkeypatch):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    chamadas = _provedor_falso(
        monkeypatch, RespostaFalsa(500), RespostaFalsa(500),
        RespostaFalsa(200, ENCONTRADA), RespostaFalsa(404))
    clinic_id = cadastrar(client).json()["id"]
    sessao = entrar(client)
    campos = {k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}

    def reenviar(**mudar):
        assert client.put("/api/clinicas/cadastro", json={**campos, **mudar}, headers=sessao).status_code == 200
        return registro(banco, clinic_id)

    assert len(chamadas) == 2  # sem resposta nos dois
    assert json.loads(reenviar().sinal_cnpj)["resultado"] == "Encontrado" and len(chamadas) == 3
    linha = reenviar(cidade="Anápolis")  # mesmo CNPJ, já respondido
    assert len(chamadas) == 3 and json.loads(linha.sinal_cnpj)["resultado"] == "Encontrado"
    linha = reenviar(cnpj="11.222.333/0001-81")
    assert len(chamadas) == 4 and json.loads(linha.sinal_cnpj)["cnpj"] == "11222333000181"


def test_consulta_lenta_nao_segura_a_conexao_do_banco(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'fila.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)

    def trocar():
        with Session(engine) as db:
            yield db

    presas = []

    def get(url, **opcoes):
        presas.append(engine.pool.checkedout())
        raise consulta.httpx.ConnectTimeout("demorou")

    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    monkeypatch.setattr(consulta.httpx, "get", get)
    monkeypatch.setitem(app.dependency_overrides, get_db, trocar)
    with TestClient(app) as cliente:
        assert cadastrar(cliente).status_code == 201
        campos = {k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}
        assert cliente.put("/api/clinicas/cadastro", json=campos, headers=entrar(cliente)).status_code == 200
    engine.dispose()
    assert presas == [0, 0, 0, 0]


def test_consulta_so_envia_o_cnpj_e_nao_aprova(client, banco, monkeypatch):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", "opencnpj")
    chamadas = _provedor_falso(monkeypatch, RespostaFalsa(200, {
        "situacao_cadastral": "Ativa", "razao_social": "Fulana de Tal 12345678901",
        "cnae_principal": "7500100", "QSA": [{"nome_socio": "Sócia Falsa"}], "email": "x@example.com",
    }))
    clinic_id = cadastrar(client).json()["id"]
    assert chamadas == [("https://api.opencnpj.org/12ABC34501DE35", {"timeout": 5})]
    linha = registro(banco, clinic_id)
    assert linha.situacao == "aguardando" and linha.consultado_em
    sinal = json.loads(linha.sinal_cnpj)
    assert sinal["resultado"] == "Encontrado" and sinal["atividade_veterinaria"] is True
    assert sinal["razao_social"] == "Fulana de Tal"
    assert "Sócia Falsa" not in linha.sinal_cnpj and "x@example.com" not in linha.sinal_cnpj
    assert "atividade veterinária: sim" in servico.resumo_do_sinal(linha.sinal_cnpj)


@pytest.mark.parametrize("provedor", ["opencnpj", "brasilapi"])
def test_do_endereco_fica_so_cidade_e_uf(client, banco, monkeypatch, provedor):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", provedor)
    _provedor_falso(monkeypatch, RespostaFalsa(200, {
        "tipo_logradouro": "Alameda", "logradouro": "das Acácias", "numero": "4321",
        "complemento": "Sala 9", "bairro": "Jardim Falso", "municipio": "Anápolis", "uf": "GO",
        "cep": "75000111",
    }))
    linha = registro(banco, cadastrar(client).json()["id"])
    assert json.loads(linha.sinal_cnpj)["cidade_uf"] == "Anápolis - GO"
    for sobra in ("Alameda", "Acácias", "4321", "Sala 9", "Jardim Falso", "75000111"):
        assert sobra not in json.dumps(json.loads(linha.sinal_cnpj), ensure_ascii=False)
    assert "Anápolis - GO" in servico.resumo_do_sinal(linha.sinal_cnpj)


@pytest.mark.parametrize("cpf", ["12345678901", "123.456.789-01", "123.456.789 01", "123456789-01"])
def test_cpf_nao_fica_no_nome(client, banco, monkeypatch, cpf):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", LIGADA)
    _provedor_falso(monkeypatch, RespostaFalsa(200, {
        "razao_social": f"Fulana de Tal {cpf}", "nome_fantasia": f"{cpf} Clínica Falsa"}))
    linha = registro(banco, cadastrar(client).json()["id"])
    sinal = json.loads(linha.sinal_cnpj)
    assert (sinal["razao_social"], sinal["nome_fantasia"]) == ("Fulana de Tal", "Clínica Falsa")


def test_pagina_de_quem_nao_tem_cnpj_pula_a_receita(client, correio):
    cadastrar(client)
    com = client.get(_link(correio)).text
    assert "Conferir o CNPJ na Receita" in com and "registro do estabelecimento" in com
    assert mensagens.PASSO_SEM_CNPJ not in com
    correio.enviados.clear()  # _link lê o primeiro e-mail
    cadastrar(client, email="outra@example.com", sem_cnpj=True, cnpj=None)
    sem = client.get(_link(correio)).text
    assert "solucoes.receita.fazenda.gov.br" not in sem
    assert mensagens.PASSO_SEM_CNPJ in sem and "registro do consultório" in sem
    assert "Conferir o registro do estabelecimento" not in sem  # o motivo pronto de recusa continua


def test_aprovar_grava_quando_o_crmv_foi_conferido(client, banco, correio):
    primeira = cadastrar(client).json()["id"]
    link = _link(correio)
    assert registro(banco, primeira).crmv_conferido_em is None
    assert client.post(link, data={"acao": "aprovar", "crmv_visto": "CRMV-GO 1"}).status_code == 422
    assert registro(banco, primeira).crmv_conferido_em is None
    assert client.post(link, data={"acao": "aprovar", "crmv_visto": "CRMV-GO 12345"}).status_code == 200
    assert registro(banco, primeira).crmv_conferido_em == registro(banco, primeira).decidido_em is not None
    segunda = cadastrar(client, email="outra@example.com").json()["id"]
    decidir(banco, segunda, aprovar=False)
    assert registro(banco, segunda).crmv_conferido_em is None


def test_provedor_fora_do_ar_tenta_o_segundo_e_nada_trava(client, banco, monkeypatch, caplog):
    monkeypatch.setattr(config, "CLINICA_CNPJ_PROVEDOR", "opencnpj")
    chamadas = _provedor_falso(monkeypatch, consulta.httpx.ConnectTimeout("demorou"), RespostaFalsa(500))
    with caplog.at_level(logging.WARNING):
        resposta = cadastrar(client)
    assert resposta.status_code == 201
    assert [url for url, _ in chamadas] == [
        "https://api.opencnpj.org/12ABC34501DE35", "https://brasilapi.com.br/api/cnpj/v1/12ABC34501DE35"]
    linha = registro(banco, resposta.json()["id"])
    assert linha.situacao == "aguardando"
    assert json.loads(linha.sinal_cnpj)["resultado"] == "Sem resposta"
    assert "12ABC34501DE35" not in caplog.text


def test_trocar_crmv_depois_de_aprovada_entra_na_lista_sem_travar(client, banco):
    clinic_id = cadastrar(client).json()["id"]
    decidir(banco, clinic_id)
    sessao = entrar(client)
    mesmo = {"cnpj": "12.ABC.345/01DE-35", "crmv": "CRMV-GO 12345"}
    assert client.put("/api/clinicas/perfil", json=mesmo, headers=sessao).status_code == 200
    assert registro(banco, clinic_id).mudou_depois_em is None
    assert client.put("/api/clinicas/perfil", json={"crmv": "CRMV-GO 2"}, headers=sessao).status_code == 200
    assert registro(banco, clinic_id).mudou_depois_em is not None
    assert client.get("/api/clinicas/pacientes", headers=sessao).status_code == 200


def test_banco_antigo_ganha_a_tabela_e_as_clinicas_seguem_aprovadas():
    engine, esquema = _novo_engine()
    try:
        antigas = [t for t in Base.metadata.sorted_tables if t.name != "clinica_conferencias"]
        Base.metadata.create_all(engine, tables=antigas)
        with Session(engine) as db:
            db.execute(Clinic.__table__.insert().values(nome="De Antes", email="a@example.com", senha_hash="x"))
            db.commit()
        Base.metadata.create_all(engine)  # o que o servidor faz ao subir
        with Session(engine) as db:
            clinica = db.query(Clinic).one()
            assert clinica.conferencia is None and servico.aprovada(clinica)
            assert servico.so_aprovadas(db.query(Clinic)).count() == 1
    finally:
        _descartar(engine, esquema)


def _comandos():
    arquivo = Path(servico.__file__).with_name("comandos.sql").read_text(encoding="utf-8")
    comandos = {}
    for bloco in arquivo.split(";"):
        nome = re.findall(r"^-- ([a-z]+)(?=[:( ]|$)", bloco, re.M)
        sql = "\n".join(l for l in bloco.splitlines() if not l.startswith("--")).strip()
        if sql:
            comandos[nome[-1]] = sql
    return comandos


def _rodar(banco, nome, clinic_id=0, crmv="CRMV-XX 00000"):
    with banco.connect() as conexao:
        if banco.dialect.name == "postgresql":
            conexao.execute(text(f'SET search_path TO "{banco.get_execution_options()["schema_translate_map"][None]}"'))
        comando = _comandos()[nome].replace("clinic_id = 0", f"clinic_id = {clinic_id}")
        resultado = conexao.execute(text(comando.replace("CRMV-XX 00000", crmv)))
        saida = resultado.fetchall() if resultado.returns_rows else resultado.rowcount
        conexao.commit()
        return saida


def test_comandos_prontos_para_o_banco(client, banco):
    comandos = _comandos()
    assert list(comandos) == ["listar", "aprovar", "recusar", "mudaram", "conferido", "desfazer"]
    primeira = cadastrar(client).json()["id"]
    segunda = cadastrar(client, email="outra@example.com").json()["id"]

    rodar = partial(_rodar, banco)

    assert [linha.id for linha in rodar("listar")] == [primeira, segunda]
    for nome in ("aprovar", "recusar", "desfazer"):
        assert rodar(nome) == 0  # sem trocar o número, nada muda
    assert rodar("aprovar", primeira) == 0  # com o CRMV de exemplo, nada muda
    assert rodar("aprovar", primeira, "CRMV-GO 99999") == 0
    assert registro(banco, primeira).crmv_conferido_em is None
    assert rodar("aprovar", primeira, "crmv-go 12345") == 1
    assert registro(banco, primeira).crmv_conferido_em is not None
    assert rodar("recusar", segunda) == 1
    assert registro(banco, segunda).crmv_conferido_em is None
    assert rodar("aprovar", segunda, "CRMV-GO 12345") == 0
    assert rodar("listar") == []
    assert client.get("/api/clinicas/pacientes", headers=entrar(client)).status_code == 200
    assert rodar("desfazer", primeira) == 1
    assert registro(banco, primeira).crmv_conferido_em is None
    assert client.get("/api/clinicas/pacientes", headers=entrar(client)).status_code == 403
    with Session(banco) as db:
        db.get(ClinicaConferencia, primeira).mudou_depois_em = datetime.now(timezone.utc)
        db.commit()
    assert [linha.id for linha in rodar("mudaram")] == [primeira]
    assert rodar("conferido", primeira) == 1
    assert rodar("mudaram") == []


def test_link_antigo_nao_vale_depois_de_desfazer(client, banco, correio):
    clinic_id = cadastrar(client).json()["id"]
    link = _link(correio)
    aprovar = {"acao": "aprovar", "crmv_visto": "CRMV-GO 12345"}
    assert client.post(link, data=aprovar).status_code == 200

    assert _rodar(banco, "desfazer", clinic_id) == 1
    assert client.get(link).status_code == 410
    assert client.post(link, data=aprovar).status_code == 410
    assert registro(banco, clinic_id).situacao == "aguardando"
    assert registro(banco, clinic_id).versao == 2


def test_os_passos_da_conferencia_sao_os_mesmos_no_sql():
    arquivo = Path(servico.__file__).with_name("comandos.sql").read_text(encoding="utf-8")
    for numero, passo in enumerate(mensagens.PASSOS, 1):
        assert f"-- {numero}. {passo}" in arquivo
    assert f"--    {mensagens.PASSO_SEM_CNPJ}" in arquivo


def test_recusado_so_e_apagado_com_prazo_definido(client, banco, monkeypatch):
    recusada = cadastrar(client).json()["id"]
    pendente = cadastrar(client, email="p@example.com").json()["id"]
    decidir(banco, recusada, aprovar=False)
    with Session(banco) as db:
        velho = datetime.now(timezone.utc) - timedelta(days=40)
        db.get(ClinicaConferencia, recusada).decidido_em = velho
        db.get(ClinicaConferencia, pendente).enviado_em = velho
        db.add(User(id=9, nome="Tutor", email="t@example.com", senha_hash="x"))
        db.commit()
        assert servico.expurgar_recusados(db) == 0

    monkeypatch.setattr(config, "CLINICA_RETENCAO_DIAS", "30")
    assert cadastrar(client, email="n@example.com").status_code == 201
    with Session(banco) as db:
        assert db.get(Clinic, recusada) is None and db.get(ClinicaConferencia, recusada) is None
        assert db.get(Clinic, pendente) is not None


# ---- Com o servidor de verdade: conexões separadas, em arquivo SQLite ou em PostgreSQL ----

@pytest.fixture
def banco_vazio(tmp_path, monkeypatch):
    """Banco sem nenhuma tabela, com uma conexão por pedido."""
    url = os.getenv("CLINIC_TEST_DATABASE_URL")
    esquema = None
    if url:
        esquema = "test_conf_" + uuid4().hex
        administrador = create_engine(url)
        with administrador.begin() as conexao:
            conexao.execute(CreateSchema(esquema))
        engine = create_engine(url, connect_args={"options": f"-csearch_path={esquema}"})
    else:
        engine = create_engine(f"sqlite:///{tmp_path / 'conf.db'}", connect_args={"check_same_thread": False})

    def trocar():
        with Session(engine) as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, trocar)
    try:
        yield engine
    finally:
        engine.dispose()
        if esquema:
            with administrador.begin() as conexao:
                conexao.execute(DropSchema(esquema, cascade=True))
            administrador.dispose()


def _ao_mesmo_tempo(*pedidos):
    with ThreadPoolExecutor(max_workers=len(pedidos)) as fila:
        return [f.result(timeout=60) for f in [fila.submit(p) for p in pedidos]]


def _esperar_os_dois(monkeypatch, onde, nome):
    """Segura os dois pedidos no mesmo ponto, para um não terminar antes de o outro começar."""
    barreira = threading.Barrier(2, timeout=30)
    original = getattr(onde, nome)

    def junto(*args):
        barreira.wait()
        return original(*args)

    monkeypatch.setattr(onde, nome, junto)


def _correcao(**mudar):
    return {**{k: v for k, v in CADASTRO.items() if k not in ("email", "senha")}, **mudar}


def test_servidor_cria_a_tabela_ao_subir_com_clinicas_antigas(banco_vazio, monkeypatch):
    import app.main as servidor

    antigas = [t for t in Base.metadata.sorted_tables if t.name != "clinica_conferencias"]
    Base.metadata.create_all(banco_vazio, tables=antigas)
    with Session(banco_vazio) as db:
        db.execute(Clinic.__table__.insert().values(
            nome="De Antes", email="antes@example.com", senha_hash=get_password_hash("senha123")))
        db.commit()
    assert "clinica_conferencias" not in inspect(banco_vazio).get_table_names()

    monkeypatch.setattr(servidor, "engine", banco_vazio)
    with TestClient(app) as cliente:  # entrar no bloco é subir o servidor
        assert "clinica_conferencias" in inspect(banco_vazio).get_table_names()
        antiga = entrar(cliente, "antes@example.com")
        assert cliente.get("/api/clinicas/pacientes", headers=antiga).status_code == 200
        assert cliente.get("/api/clinicas/me", headers=antiga).json()["conferencia"]["situacao"] == "aprovada"
        assert cadastrar(cliente).status_code == 201
        assert cliente.get("/api/clinicas/pacientes", headers=entrar(cliente)).status_code == 403
        assert [c["nome"] for c in cliente.get("/api/clinicas/publicas").json()] == ["De Antes"]


def test_cadastro_e_gravado_por_inteiro_ou_nada(banco_vazio):
    Base.metadata.create_all(banco_vazio)
    ClinicaConferencia.__table__.drop(banco_vazio)  # a segunda gravação vai falhar de verdade
    with TestClient(app) as cliente:
        assert cadastrar(cliente).status_code == 400
        with Session(banco_vazio) as db:
            assert db.query(Clinic.id).count() == 0
        ClinicaConferencia.__table__.create(banco_vazio)
        assert cadastrar(cliente).status_code == 201  # e a pessoa consegue tentar de novo


def test_dois_cadastros_ao_mesmo_tempo_com_o_mesmo_email(banco_vazio, monkeypatch):
    Base.metadata.create_all(banco_vazio)
    _esperar_os_dois(monkeypatch, clinicas, "get_password_hash")  # os dois já viram o e-mail livre
    with TestClient(app) as cliente:
        respostas = _ao_mesmo_tempo(lambda: cadastrar(cliente), lambda: cadastrar(cliente))
    assert sorted(r.status_code for r in respostas) == [201, 400]
    with Session(banco_vazio) as db:
        assert db.query(Clinic.id).count() == 1 and db.query(ClinicaConferencia).count() == 1


def test_duas_correcoes_ao_mesmo_tempo_contam_as_duas(banco_vazio, monkeypatch):
    Base.metadata.create_all(banco_vazio)
    with TestClient(app) as cliente:
        clinic_id = cadastrar(cliente).json()["id"]
        sessao = entrar(cliente)
        _esperar_os_dois(monkeypatch, servico.reenvio_limiter, "is_allowed")  # os dois leram a versão 1
        respostas = _ao_mesmo_tempo(
            lambda: cliente.put("/api/clinicas/cadastro", json=_correcao(crmv="CRMV-GO 111"), headers=sessao),
            lambda: cliente.put("/api/clinicas/cadastro", json=_correcao(crmv="CRMV-GO 222"), headers=sessao),
        )
    assert [r.status_code for r in respostas] == [200, 200]
    # quem decidia sobre o envio 2 não decide mais nada: o que vale é o último
    with Session(banco_vazio) as db:
        assert db.get(ClinicaConferencia, clinic_id).versao == 3
        assert not servico.decidir(db, clinic_id, 2, False, "atrasada")


def test_correcao_que_chega_junto_com_a_aprovacao_nao_troca_o_que_foi_aprovado(banco_vazio, monkeypatch):
    Base.metadata.create_all(banco_vazio)
    with TestClient(app) as cliente:
        clinic_id = cadastrar(cliente).json()["id"]
        sessao = entrar(cliente)

        def aprovar_no_meio(chave):
            decidir(banco_vazio, clinic_id)  # a aprovação entra depois de a correção ler o cadastro
            return True

        monkeypatch.setattr(servico.reenvio_limiter, "is_allowed", aprovar_no_meio)
        resposta = cliente.put("/api/clinicas/cadastro", json=_correcao(crmv="CRMV-GO 999"), headers=sessao)
    assert resposta.status_code == 409, resposta.text
    with Session(banco_vazio) as db:
        assert db.get(Clinic, clinic_id).crmv == CADASTRO["crmv"]
        assert db.get(ClinicaConferencia, clinic_id).situacao == "aprovada"


def test_duas_decisoes_ao_mesmo_tempo_so_uma_vale(banco_vazio, monkeypatch):
    Base.metadata.create_all(banco_vazio)
    with TestClient(app) as cliente:
        clinic_id = cadastrar(cliente).json()["id"]
    barreira = threading.Barrier(2, timeout=30)

    def decide(aprovar):
        with Session(banco_vazio) as db:
            barreira.wait()
            return servico.decidir(db, clinic_id, 1, aprovar, "Motivo de teste.", CADASTRO["crmv"])

    aprovou, recusou = _ao_mesmo_tempo(lambda: decide(True), lambda: decide(False))
    assert aprovou != recusou
    with Session(banco_vazio) as db:
        assert db.get(ClinicaConferencia, clinic_id).situacao == ("aprovada" if aprovou else "recusada")
