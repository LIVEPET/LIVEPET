"""Exclusão da conta do tutor (DELETE /api/v1/auth/me). Só dados falsos.

Roda em SQLite ou, com CLINIC_TEST_DATABASE_URL, num esquema descartável de PostgreSQL.
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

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
