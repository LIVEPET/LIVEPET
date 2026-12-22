"""Exclusão da conta do tutor (DELETE /api/v1/auth/me). Só dados falsos.

Roda em SQLite ou, com CLINIC_TEST_DATABASE_URL, num esquema descartável de PostgreSQL.
"""
import logging
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.models.care_contact import CareContact
from app.models.clinic import Clinic
from app.models.clinic_appointment import ClinicAppointment
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.lineage import Lineage
from app.models.lineage_request import LineageRequest
from app.models.marketplace_listing import MarketplaceListing
from app.models.medical_record import MedicalRecord
from app.models.pet import Pet
from app.models.pet_swipe import PetSwipe
from app.models.testimonial import Testimonial
from app.models.user import User
from app.models.user_photo import UserPhoto
from app.models.vaccine import Vaccine
from tests.helpers_conta import (
    ROTA,
    ROTA_CLINICA,
    SENHA,
    abrir_banco,
    clinica,
    com_postgres,
    contar,
    semear,
    tutor,
)

CONFIRMA = {"confirmacao": "EXCLUIR"}


@pytest.fixture
def banco(tmp_path, monkeypatch):
    engine, fechar = abrir_banco(tmp_path)

    def trocar():
        with Session(engine) as db:
            yield db

    monkeypatch.setitem(app.dependency_overrides, get_db, trocar)
    semear(engine)
    try:
        yield engine
    finally:
        fechar()


@pytest.fixture
def client(banco):
    with TestClient(app) as cliente:
        yield cliente


def excluir(client, headers, corpo=CONFIRMA):
    return client.request("DELETE", f"{ROTA}/me", headers=headers, json=corpo)


def tudo_da_ana(engine):
    """Quantas linhas existem hoje, em cada tabela, ligadas à Ana (conta 1 e pets 1 e 2)."""
    with Session(engine) as db:
        pets = [1, 2]
        return {
            "conta": db.query(User).filter(User.id == 1).count(),
            "pets": db.query(Pet).filter(Pet.user_id == 1).count(),
            "vacinas": db.query(Vaccine).filter(Vaccine.pet_id.in_(pets)).count(),
            "prontuario": db.query(MedicalRecord).filter(MedicalRecord.pet_id.in_(pets)).count(),
            "contatos": db.query(CareContact).filter(CareContact.pet_id.in_(pets)).count(),
            "pedigree": db.query(Lineage).filter(Lineage.pet_id.in_(pets)).count(),
            "fotos": db.query(UserPhoto).filter(UserPhoto.user_id == 1).count(),
            "depoimento": db.query(Testimonial).filter(Testimonial.user_id == 1).count(),
            "anuncios": db.query(MarketplaceListing).filter(MarketplaceListing.user_id == 1).count(),
            "vinculos": db.query(ClinicPetLinkRequest).filter(ClinicPetLinkRequest.pet_id.in_(pets)).count(),
        }


# --- a confirmação ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    "corpo",
    [None, {}, {"confirmacao": None}, {"confirmacao": ""}, {"confirmacao": "excluir"},
     {"confirmacao": "EXCLUIR "}, {"confirmacao": "Excluir"}, {"confirmacao": "SIM"}],
)
def test_sem_a_palavra_exata_recusa_e_nada_e_apagado(client, banco, corpo):
    antes = tudo_da_ana(banco)
    r = client.request("DELETE", f"{ROTA}/me", headers=tutor(1), **({"json": corpo} if corpo is not None else {}))
    assert r.status_code == 400, r.text
    assert "EXCLUIR" in r.json()["detail"]
    assert tudo_da_ana(banco) == antes
    assert client.get(f"{ROTA}/me", headers=tutor(1)).status_code == 200


def test_confirmacao_de_tipo_errado_recusa(client, banco):
    r = excluir(client, tutor(1), {"confirmacao": 123})
    assert r.status_code in (400, 422)
    assert contar(banco, User, id=1) == 1


def test_sem_login_e_com_token_de_clinica_nao_exclui(client, banco):
    assert excluir(client, {}).status_code == 401
    assert excluir(client, {"Authorization": "Bearer lixo"}).status_code == 401
    assert excluir(client, clinica(1)).status_code == 403
    assert contar(banco, User) == 3
    assert contar(banco, Clinic) == 1


# --- o que apaga ------------------------------------------------------------------------------


def test_exclui_a_conta_e_tudo_que_depende_dela(client, banco):
    assert all(v >= 1 for v in tudo_da_ana(banco).values()), tudo_da_ana(banco)
    r = excluir(client, tutor(1))
    assert r.status_code == 204, r.text
    assert r.content == b""
    assert tudo_da_ana(banco) == {chave: 0 for chave in tudo_da_ana(banco)}
    with Session(banco) as db:
        # Pedidos de pedigree em que a Ana participa, e curtidas dos pets dela, também saem.
        assert db.query(LineageRequest).filter(LineageRequest.solicitado_user_id == 1).count() == 0
        assert db.query(LineageRequest).filter(LineageRequest.ascendente_pet_id.in_([1, 2])).count() == 0
        assert db.query(PetSwipe).filter(PetSwipe.pet_origem_id.in_([1, 2])).count() == 0
        assert db.query(PetSwipe).filter(PetSwipe.pet_destino_id.in_([1, 2])).count() == 0


def test_o_token_antigo_e_o_login_deixam_de_valer(client, banco):
    token_antigo = tutor(1)
    assert client.get(f"{ROTA}/me", headers=token_antigo).status_code == 200
    assert excluir(client, token_antigo).status_code == 204
    assert client.get(f"{ROTA}/me", headers=token_antigo).status_code == 401
    assert client.get("/api/v1/pets", headers=token_antigo).status_code == 401
    assert excluir(client, token_antigo).status_code == 401  # a segunda tentativa não acha ninguém
    r = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA})
    assert r.status_code == 401


def test_o_mesmo_email_pode_se_cadastrar_de_novo_depois(client, banco):
    assert excluir(client, tutor(1)).status_code == 204
    r = client.post(f"{ROTA}/register", json={"nome": "Ana Nova", "email": "ana@example.com", "senha": "outra123"})
    assert r.status_code == 201, r.text
    with Session(banco) as db:
        nova = db.query(User).filter(User.email == "ana@example.com").one()
        assert db.query(Pet).filter(Pet.user_id == nova.id).count() == 0


# --- o que fica -------------------------------------------------------------------------------


def test_o_que_a_clinica_registrou_fica_com_a_clinica(client, banco):
    assert excluir(client, tutor(1)).status_code == 204
    with Session(banco) as db:
        atendimentos = {a.id: a for a in db.query(ClinicAppointment).all()}
        assert set(atendimentos) == {1, 2, 3}
        for numero in (1, 2):
            assert atendimentos[numero].pet_id is None  # só o elo com o pet some
        assert atendimentos[1].pet_name == "Luna"
        assert atendimentos[1].tutor == "Ana Tutora"
        assert atendimentos[1].diagnostico == "Diagnóstico da clínica"
        assert atendimentos[1].prescricao == "Receita da clínica"
        assert atendimentos[3].pet_id == 3  # paciente de outro tutor não muda
        assert db.get(Clinic, 1) is not None
    # A clínica continua vendo os atendimentos dela, sem o elo com o pet.
    lista = client.get(f"{ROTA_CLINICA}/agendamentos", headers=clinica(1))
    assert lista.status_code == 200
    por_numero = {a["id"]: a for a in lista.json()}
    assert set(por_numero) == {1, 2, 3}
    assert por_numero[1]["diagnostico"] == "Diagnóstico da clínica"
    assert por_numero[1]["pet_id"] is None
    assert por_numero[3]["pet_id"] == 3
    pacientes = client.get(f"{ROTA_CLINICA}/pacientes", headers=clinica(1)).json()
    assert {p["name"] for p in pacientes} == {"Luna", "Thor", "Mel"}
    assert next(p for p in pacientes if p["name"] == "Luna")["linked_pet_id"] is None


def test_os_vinculos_com_clinicas_terminam_e_a_clinica_perde_o_acesso_ao_pet(client, banco):
    assert client.get(f"{ROTA_CLINICA}/pacientes/1", headers=clinica(1)).status_code == 200
    assert excluir(client, tutor(1)).status_code == 204
    assert client.get(f"{ROTA_CLINICA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA_CLINICA}/pacientes/1/atendimentos", headers=clinica(1)).status_code == 404
    pedidos = client.get(f"{ROTA_CLINICA}/solicitacoes-vinculo", headers=clinica(1)).json()
    assert [p["id"] for p in pedidos] == [4]  # só o do pet de outro tutor
    assert contar(banco, ClinicPetLinkRequest, pet_id=3, status="aprovado") == 1


def test_dados_dos_outros_tutores_ficam_e_perdem_so_o_elo_com_a_conta_excluida(client, banco):
    assert excluir(client, tutor(1)).status_code == 204
    with Session(banco) as db:
        assert {u.id for u in db.query(User).all()} == {2, 3}
        assert {p.id for p in db.query(Pet).all()} == {3, 4}
        anuncio_da_bia = db.query(MarketplaceListing).filter_by(user_id=2).one()
        assert anuncio_da_bia.pet_id is None and anuncio_da_bia.titulo == "Anúncio da Bia com a Luna"
        pedigree_da_mel = db.query(Lineage).filter_by(pet_id=3).one()
        assert pedigree_da_mel.pai_pet_id is None and pedigree_da_mel.pai_nome == "Thor"
        # O pedido entre Bia e Caio não tinha relação com a Ana.
        assert db.query(LineageRequest).count() == 1
        assert db.query(PetSwipe).filter_by(pet_origem_id=3, pet_destino_id=4).count() == 1
        assert db.query(Pet).filter_by(id=4).one().nome == "Rex"
    assert client.get(f"{ROTA}/me", headers=tutor(2)).status_code == 200


def test_excluir_a_conta_de_uma_pessoa_nao_mexe_na_de_outra(client, banco):
    antes = tudo_da_ana(banco)
    assert excluir(client, tutor(3)).status_code == 204  # Caio
    assert tudo_da_ana(banco) == {
        **antes,
        "pedigree": antes["pedigree"],
    }
    with Session(banco) as db:
        assert {u.id for u in db.query(User).all()} == {1, 2}
        assert db.query(Lineage).filter_by(pet_id=1).one().pai_pet_id is None  # o pai era o pet do Caio
        assert db.query(Lineage).filter_by(pet_id=1).one().pai_nome == "Rex"
    assert client.get(f"{ROTA}/me", headers=tutor(1)).status_code == 200


def test_ninguem_exclui_a_conta_de_outro_so_com_o_numero(client, banco):
    # A rota não recebe número: sempre é a conta do token. Um token de número que não existe não apaga ninguém.
    assert excluir(client, tutor(99)).status_code == 401
    assert contar(banco, User) == 3


# --- tudo ou nada -----------------------------------------------------------------------------


def test_se_algo_falhar_no_meio_nada_e_apagado(client, banco):
    antes = tudo_da_ana(banco)

    def falha(self, instancia, *a, **k):
        raise RuntimeError("falha de teste")

    with pytest.MonkeyPatch.context() as sabotagem:
        sabotagem.setattr(Session, "delete", falha)
        r = excluir(client, tutor(1))
    assert r.status_code == 500
    assert "Nada foi apagado" in r.json()["detail"]
    assert tudo_da_ana(banco) == antes
    with Session(banco) as db:
        # Os passos que já tinham rodado dentro da transação foram desfeitos.
        assert {a.id: a.pet_id for a in db.query(ClinicAppointment).all()} == {1: 1, 2: 2, 3: 3}
        assert db.query(LineageRequest).count() == 2
        assert db.query(PetSwipe).count() == 3
        assert db.query(Lineage).filter_by(pet_id=3).one().pai_pet_id == 2
    assert client.get(f"{ROTA}/me", headers=tutor(1)).status_code == 200


@pytest.mark.skipif(not com_postgres(), reason="a trava de linha só vale no PostgreSQL")
def test_duas_exclusoes_ao_mesmo_tempo_valem_uma_so(client, banco):
    def um_pedido(_):
        with TestClient(app) as outro:
            return excluir(outro, tutor(1)).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        codigos = sorted(pool.map(um_pedido, range(2)))
    assert codigos == [204, 401], codigos
    assert contar(banco, User, id=1) == 0


# --- login recente ---------------------------------------------------------------------------


def token_de(numero, emitido_ha=None, com_iat=True, adiante=0):
    """Token do tutor emitido há `emitido_ha` segundos (ou sem data de emissão)."""
    agora = int(time.time())
    carga = {"sub": str(numero), "exp": agora + 3600}
    if com_iat:
        carga["iat"] = agora - (emitido_ha or 0) + adiante
    codificado = jwt.encode(carga, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return {"Authorization": f"Bearer {codificado}"}


@pytest.mark.parametrize(
    "cabecalho",
    [
        pytest.param(lambda: token_de(1, emitido_ha=601), id="emitido-ha-mais-de-10-min"),
        pytest.param(lambda: token_de(1, emitido_ha=86000), id="emitido-ha-quase-um-dia"),
        pytest.param(lambda: token_de(1, com_iat=False), id="sem-data-de-emissao"),
    ],
)
def test_login_antigo_nao_exclui_e_pede_para_entrar_de_novo(client, banco, cabecalho):
    antes = tudo_da_ana(banco)
    r = excluir(client, cabecalho())
    assert r.status_code == 401, r.text
    assert r.json()["codigo"] == "login_recente_obrigatorio"
    assert r.json()["detail"] == "Por segurança, entre de novo para excluir a conta."
    assert tudo_da_ana(banco) == antes


def test_data_de_emissao_no_futuro_nem_vale_como_token(client, banco):
    assert excluir(client, token_de(1, adiante=3600)).status_code == 401
    assert contar(banco, User, id=1) == 1


def test_login_de_ate_10_minutos_exclui(client, banco):
    assert excluir(client, token_de(1, emitido_ha=590)).status_code == 204
    assert contar(banco, User, id=1) == 0


def test_depois_de_entrar_de_novo_a_exclusao_passa(client, banco):
    antigo = token_de(1, emitido_ha=7200)
    assert excluir(client, antigo).status_code == 401
    novo = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA}).json()["access_token"]
    assert excluir(client, {"Authorization": f"Bearer {novo}"}).status_code == 204


def test_palavra_errada_ainda_da_400_mesmo_com_login_antigo(client, banco):
    r = excluir(client, token_de(1, emitido_ha=7200), {"confirmacao": "sim"})
    assert r.status_code == 400


def test_token_de_clinica_continua_403_e_sem_login_401(client, banco):
    assert excluir(client, clinica(1)).status_code == 403
    assert excluir(client, {}).status_code == 401


def test_o_login_com_senha_ja_traz_a_data_de_emissao(client, banco):
    r = client.post(f"{ROTA}/login", json={"email": "bia@example.com", "senha": SENHA})
    carga = jwt.decode(r.json()["access_token"], settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert abs(carga["iat"] - time.time()) < 60


# --- erro registrado sem dado pessoal --------------------------------------------------------


def test_a_falha_da_exclusao_vai_para_o_registro_so_com_o_tipo_do_erro(client, banco, caplog):
    def falha(self, instancia, *a, **k):
        raise RuntimeError("detalhe com ana@example.com e 62999990001")

    with pytest.MonkeyPatch.context() as sabotagem:
        sabotagem.setattr(Session, "delete", falha)
        with caplog.at_level(logging.ERROR):
            r = excluir(client, tutor(1))
    assert r.status_code == 500
    texto = " ".join(registro.getMessage() for registro in caplog.records)
    assert "RuntimeError" in texto
    assert "ana@example.com" not in texto and "62999990001" not in texto and "Ana" not in texto


# --- banco antigo recebe a coluna e o índice único do Google -----------------------------------


def test_banco_que_ja_existia_ganha_a_coluna_e_o_indice_unico_do_google(tmp_path, monkeypatch):
    from sqlalchemy import inspect

    import app.main as principal

    engine, fechar = abrir_banco(tmp_path)
    try:
        with engine.begin() as conexao:  # users do jeito antigo, sem google_sub
            conexao.execute(text(
                "CREATE TABLE users (id INTEGER PRIMARY KEY, nome VARCHAR(150) NOT NULL, "
                "email VARCHAR(255) NOT NULL UNIQUE, senha_hash VARCHAR(255) NOT NULL, "
                "telefone VARCHAR(20), foto_url VARCHAR, cidade VARCHAR(100), estado VARCHAR(50), "
                "nome_canil VARCHAR(150), bio VARCHAR, criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)"
                if engine.dialect.name == "sqlite" else
                "CREATE TABLE users (id SERIAL PRIMARY KEY, nome VARCHAR(150) NOT NULL, "
                "email VARCHAR(255) NOT NULL UNIQUE, senha_hash VARCHAR(255) NOT NULL, "
                "telefone VARCHAR(20), foto_url VARCHAR, cidade VARCHAR(100), estado VARCHAR(50), "
                "nome_canil VARCHAR(150), bio VARCHAR, criado_em TIMESTAMPTZ DEFAULT now() NOT NULL)"
            ))
            conexao.execute(text(
                "INSERT INTO users (nome, email, senha_hash) VALUES ('Antiga', 'antiga@example.com', 'x')"
            ))
        monkeypatch.setattr(principal, "engine", engine)
        for _ in range(2):  # duas subidas seguidas: a segunda não pode quebrar
            with TestClient(app):
                pass
        colunas = {c["name"] for c in inspect(engine).get_columns("users")}
        assert "google_sub" in colunas
        indices = [i for i in inspect(engine).get_indexes("users") if i["name"] == "ix_users_google_sub"]
        assert indices and indices[0]["unique"]
        with engine.begin() as conexao:
            assert conexao.execute(text("SELECT google_sub FROM users")).scalar() is None  # conta antiga intacta
            conexao.execute(text("INSERT INTO users (nome, email, senha_hash, google_sub) VALUES ('A','a@example.com','!','s1')"))
        with pytest.raises(Exception):
            with engine.begin() as conexao:
                conexao.execute(text("INSERT INTO users (nome, email, senha_hash, google_sub) VALUES ('B','b@example.com','!','s1')"))
    finally:
        fechar()


# --- trava dos pets (só PostgreSQL) -----------------------------------------------------------


@pytest.mark.skipif(not com_postgres(), reason="a trava de linha só vale no PostgreSQL")
def test_pedido_de_vinculo_no_meio_da_exclusao_espera_e_nao_causa_erro(client, banco):
    """Uma clínica que acabou de gravar um pedido para o pet não derruba a exclusão: ela espera e termina."""
    resultado = {}
    with banco.connect() as conexao:
        transacao = conexao.begin()
        conexao.execute(text(
            "INSERT INTO clinic_pet_link_requests (clinic_id, pet_id, status) VALUES (1, 1, 'pendente')"
        ))

        def exclui():
            with TestClient(app) as outro:
                resultado["codigo"] = excluir(outro, tutor(1)).status_code

        fio = threading.Thread(target=exclui)
        fio.start()
        fio.join(timeout=2)
        assert fio.is_alive(), "a exclusão devia esperar o pedido que ainda não terminou"
        transacao.commit()
    fio.join(timeout=30)
    assert resultado["codigo"] == 204
    assert contar(banco, ClinicPetLinkRequest, pet_id=1) == 0
    assert contar(banco, User, id=1) == 0


# --- POST /auth/me/excluir (mesma regra do DELETE) e folga de relógio ---------------------------


def excluir_post(client, headers, corpo=CONFIRMA):
    kwargs = {"json": corpo} if corpo is not None else {}
    return client.post(f"{ROTA}/me/excluir", headers=headers, **kwargs)


def test_post_exclui_a_conta_e_tudo_que_depende_dela(client, banco):
    r = excluir_post(client, tutor(1))
    assert r.status_code == 204, r.text
    assert r.content == b""
    assert tudo_da_ana(banco) == {chave: 0 for chave in tudo_da_ana(banco)}
    assert client.get(f"{ROTA}/me", headers=tutor(1)).status_code == 401
    assert contar(banco, User) == 2


@pytest.mark.parametrize(
    "corpo",
    [None, {}, {"confirmacao": None}, {"confirmacao": ""}, {"confirmacao": "excluir"}, {"confirmacao": "SIM"}],
)
def test_post_sem_a_palavra_exata_recusa_igual_ao_delete(client, banco, corpo):
    antes = tudo_da_ana(banco)
    r = excluir_post(client, tutor(1), corpo)
    assert r.status_code == 400, r.text
    assert 'EXCLUIR' in r.json()["detail"]
    assert tudo_da_ana(banco) == antes


def test_post_sem_login_ou_com_clinica_ou_com_login_antigo_recusa(client, banco):
    assert excluir_post(client, {}).status_code == 401
    assert excluir_post(client, {"Authorization": "Bearer lixo"}).status_code == 401
    assert excluir_post(client, clinica(1)).status_code == 403
    antes = tudo_da_ana(banco)
    for cab in (token_de(1, emitido_ha=601), token_de(1, com_iat=False)):
        r = excluir_post(client, cab)
        assert r.status_code == 401
        assert r.json()["codigo"] == "login_recente_obrigatorio"
        assert r.json()["detail"] == "Por segurança, entre de novo para excluir a conta."
    assert tudo_da_ana(banco) == antes
    assert contar(banco, User) == 3


def test_post_responde_igual_ao_delete_nos_casos_de_recusa(client, banco):
    casos = [
        (tutor(1), {"confirmacao": "x"}),
        (token_de(1, emitido_ha=7200), CONFIRMA),
        ({}, CONFIRMA),
        (clinica(1), CONFIRMA),
    ]
    for cab, corpo in casos:
        a = excluir(client, cab, corpo)
        b = excluir_post(client, cab, corpo)
        assert (a.status_code, a.json()) == (b.status_code, b.json())


def test_post_com_login_de_ate_10_minutos_exclui_e_so_a_conta_certa(client, banco):
    assert excluir_post(client, token_de(1, emitido_ha=590)).status_code == 204
    assert contar(banco, User, id=1) == 0
    assert contar(banco, User, id=2) == 1


def test_post_se_algo_falhar_no_meio_nada_e_apagado(client, banco, monkeypatch):
    import app.api.routers.auth as rota

    def quebra(*a, **k):
        raise RuntimeError("falha de teste")

    monkeypatch.setattr(rota, "excluir_conta", quebra)
    antes = tudo_da_ana(banco)
    r = excluir_post(client, tutor(1))
    assert r.status_code == 500
    assert r.json()["detail"] == "Não foi possível excluir a conta agora. Nada foi apagado. Tente de novo."
    assert tudo_da_ana(banco) == antes


def test_o_delete_continua_existindo(client, banco):
    assert excluir(client, tutor(1)).status_code == 204


def test_token_emitido_ate_60s_no_futuro_ainda_vale(client, banco):
    assert client.get(f"{ROTA}/me", headers=token_de(1, adiante=30)).status_code == 200
    assert client.get(f"{ROTA}/me", headers=token_de(1, adiante=300)).status_code == 401
    assert excluir_post(client, token_de(1, adiante=30)).status_code == 204
