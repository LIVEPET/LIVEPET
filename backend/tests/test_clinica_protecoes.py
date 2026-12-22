"""Proteções da área da clínica: arquivar, desfazer vínculo, pedido só por código e senha atual.

Só dados falsos. Roda em SQLite (arquivo, uma conexão por pedido) ou, com CLINIC_TEST_DATABASE_URL,
num esquema descartável de PostgreSQL.
"""
import json
import os
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app.core.database import Base, get_db
from app.core.security import create_access_token, get_password_hash, vinculo_limiter
from app.main import app
from app.models.clinic import Clinic
from app.models.clinic_appointment import ClinicAppointment
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.medical_record import MedicalRecord
from app.models.pet import Pet
from app.models.user import User

ROTA = "/api/clinicas"
TUTOR_ROTA = "/api/v1/pets/solicitacoes-clinica"
FOTO_ANTIGA = "https://example.com/luna.jpg"
SEM_VINCULO = "O tutor deve aprovar"


@pytest.fixture
def banco_vazio(tmp_path, monkeypatch):
    """Banco sem nenhuma tabela, com uma conexão por pedido."""
    url = os.getenv("CLINIC_TEST_DATABASE_URL")
    esquema = None
    if url:
        esquema = "test_prot_" + uuid4().hex
        administrador = create_engine(url)
        with administrador.begin() as conexao:
            conexao.execute(CreateSchema(esquema))
        engine = create_engine(url, connect_args={"options": f"-csearch_path={esquema}"})
    else:
        engine = create_engine(f"sqlite:///{tmp_path / 'prot.db'}", connect_args={"check_same_thread": False})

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


@pytest.fixture
def banco(banco_vazio):
    Base.metadata.create_all(banco_vazio)
    with Session(banco_vazio) as db:
        db.add_all([
            Clinic(id=1, nome="Clínica Um", email="um@example.com", senha_hash=get_password_hash("senha123")),
            Clinic(id=2, nome="Clínica Dois", email="dois@example.com", senha_hash=get_password_hash("senha123")),
            User(id=1, nome="Tutor Um", email="tutor1@example.com", senha_hash="x", telefone="62999990001"),
            User(id=2, nome="Tutor Dois", email="tutor2@example.com", senha_hash="x", telefone="62999990002"),
        ])
        db.flush()
        db.add_all([
            Pet(id=1, user_id=1, nome="Luna", especie="Gato", raca="SRD", peso=5.5, foto_url=FOTO_ANTIGA),
            Pet(id=2, user_id=1, nome="Thor", especie="Cão", raca="Boxer", peso=20.0),
            Pet(id=3, user_id=2, nome="Luna", especie="Gato", raca="Siamês", peso=3.0),
        ])
        db.flush()
        db.add(MedicalRecord(pet_id=1, tipo="Consulta", descricao="Histórico do tutor"))
        db.commit()
    return banco_vazio


@pytest.fixture
def client(banco):
    with TestClient(app) as cliente:
        yield cliente


def clinica(numero=1):
    return {"Authorization": "Bearer " + create_access_token(subject=numero, role="clinic")}


def tutor(numero=1):
    return {"Authorization": "Bearer " + create_access_token(subject=numero)}


def vincular(engine, clinic_id, pet_id, status="aprovado", local=None):
    with Session(engine) as db:
        pedido = ClinicPetLinkRequest(clinic_id=clinic_id, pet_id=pet_id, status=status, local_patient_id=local)
        db.add(pedido)
        db.commit()
        return pedido.id


def envelhecer(engine, pedido_id, dias):
    from datetime import datetime, timedelta, timezone
    with Session(engine) as db:
        db.get(ClinicPetLinkRequest, pedido_id).atualizado_em = datetime.now(timezone.utc) - timedelta(days=dias)
        db.commit()


def situacao(engine, pedido_id):
    with Session(engine) as db:
        return db.get(ClinicPetLinkRequest, pedido_id).status


def codigo(engine, pet_id):
    with Session(engine) as db:
        return db.get(Pet, pet_id).token_publico


def atender(client, headers=None, pet_id=None, pet_name="Luna", tutor_nome="Tutor Um", data="2026-10-28", **extra):
    corpo = dict(pet_name=pet_name, species="Gato", tutor=tutor_nome, phone="62999990001", service="Consulta",
                 date=data, time="09:30", peso=4.2, **extra)
    if pet_id is not None:
        corpo["pet_id"] = pet_id
    resposta = client.post(f"{ROTA}/agendamentos", headers=headers or clinica(1), json=corpo)
    assert resposta.status_code == 201, resposta.text
    return resposta.json()["id"]


def ids_da_agenda(client, headers=None):
    return [a["id"] for a in client.get(f"{ROTA}/agendamentos", headers=headers or clinica(1)).json()]


def ids_dos_arquivados(client, headers=None):
    return [a["id"] for a in client.get(f"{ROTA}/agendamentos/arquivados", headers=headers or clinica(1)).json()]


def arquivado_em(engine, atendimento_id):
    with Session(engine) as db:
        return db.get(ClinicAppointment, atendimento_id).arquivado_em


def ao_mesmo_tempo(*pedidos):
    with ThreadPoolExecutor(max_workers=len(pedidos)) as fila:
        return [f.result(timeout=60) for f in [fila.submit(p) for p in pedidos]]


# ---------------------------------------------------------------------------------------------
# 1. Arquivar em vez de apagar
# ---------------------------------------------------------------------------------------------

@pytest.mark.parametrize("caminho", ["agendamentos", "atendimentos"])
def test_excluir_atendimento_so_arquiva_e_nada_e_apagado(client, banco, caminho):
    a = atender(client)
    b = atender(client, data="2026-10-29")
    assert client.delete(f"{ROTA}/{caminho}/{a}", headers=clinica(1)).status_code == 204

    assert ids_da_agenda(client) == [b]
    assert [x["id"] for x in client.get(f"{ROTA}/atendimentos", headers=clinica(1)).json()] == [b]
    assert ids_dos_arquivados(client) == [a]
    assert arquivado_em(banco, a) is not None and arquivado_em(banco, b) is None
    with Session(banco) as db:
        assert db.query(ClinicAppointment).count() == 2  # nenhuma linha saiu do banco
    # a mesma rota e o mesmo código de antes para quem já não existe na agenda
    assert client.delete(f"{ROTA}/{caminho}/{a}", headers=clinica(1)).status_code == 404
    assert client.delete(f"{ROTA}/{caminho}/9999", headers=clinica(1)).status_code == 404


def test_arquivado_some_de_todas_as_leituras_da_clinica(client, banco):
    vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    assert len(client.get(f"{ROTA}/pacientes", headers=clinica(1)).json()) == 1
    assert [x["id"] for x in client.get(f"{ROTA}/pacientes/1/atendimentos", headers=clinica(1)).json()] == [a]

    client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1))

    assert client.get(f"{ROTA}/pacientes", headers=clinica(1)).json() == []
    assert client.get(f"{ROTA}/pacientes/1/atendimentos", headers=clinica(1)).json() == []
    assert client.get(f"{ROTA}/agendamentos?data=2026-10-28", headers=clinica(1)).json() == []
    assert client.get(f"{ROTA}/agendamentos?status=Confirmado", headers=clinica(1)).json() == []


def test_arquivado_nao_pode_ser_editado(client, banco):
    a = atender(client)
    client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1))
    base = f"{ROTA}/agendamentos/{a}"
    assert client.put(base, headers=clinica(1), json={"notes": "novo"}).status_code == 409
    assert client.put(f"{ROTA}/atendimentos/{a}", headers=clinica(1), json={"notes": "novo"}).status_code == 409
    assert client.patch(base + "/status", headers=clinica(1), json={"status": "Cancelado"}).status_code == 409
    assert client.post(f"{ROTA}/atendimentos/{a}/concluir", headers=clinica(1), json={"diagnostico": "x"}).status_code == 409
    assert client.put(f"{ROTA}/pacientes/{a}", headers=clinica(1), json={"name": "Outro"}).status_code == 409
    with Session(banco) as db:
        guardado = db.get(ClinicAppointment, a)
        assert guardado.notes is None and guardado.status == "Confirmado" and guardado.diagnostico is None
        assert guardado.pet_name == "Luna"


def test_restaurar_devolve_o_atendimento_e_so_uma_vez(client, banco):
    a = atender(client)
    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1)).status_code == 409  # não está arquivado
    client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1))

    voltou = client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1))
    assert voltou.status_code == 200 and voltou.json()["id"] == a and voltou.json()["arquivado_em"] is None
    assert ids_da_agenda(client) == [a] and ids_dos_arquivados(client) == []
    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1)).status_code == 409
    assert client.post(f"{ROTA}/agendamentos/9999/restaurar", headers=clinica(1)).status_code == 404
    assert client.put(f"{ROTA}/agendamentos/{a}", headers=clinica(1), json={"notes": "de novo"}).status_code == 200


def test_clinica_nao_arquiva_nem_restaura_nem_ve_arquivado_de_outra(client, banco):
    a = atender(client)
    assert client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(2)).status_code == 404
    assert arquivado_em(banco, a) is None
    client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1))

    assert ids_dos_arquivados(client, clinica(2)) == []
    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(2)).status_code == 404
    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar?paciente=true", headers=clinica(2)).status_code == 404
    assert arquivado_em(banco, a) is not None  # continua arquivado para a dona
    assert client.get(f"{ROTA}/agendamentos/arquivados").status_code == 401
    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar").status_code == 401


def test_arquivar_paciente_com_pet_encerra_so_o_vinculo_daquele_pet(client, banco):
    pedido_pet1 = vincular(banco, 1, 1)
    pedido_pet1_outro = vincular(banco, 1, 1)            # dois aprovados do mesmo par
    pendente_pet1 = vincular(banco, 1, 1, "pendente")
    pedido_pet2 = vincular(banco, 1, 2)                   # outro pet da mesma clínica
    pedido_outra_clinica = vincular(banco, 2, 1)          # mesmo pet, outra clínica
    a1 = atender(client, pet_id=1)
    a2 = atender(client, pet_id=1, data="2026-10-29")
    b = atender(client, pet_id=2, pet_name="Thor")

    resposta = client.delete(f"{ROTA}/pacientes/{a1}", headers=clinica(1))
    assert resposta.status_code == 200, resposta.text

    assert sorted(ids_dos_arquivados(client)) == sorted([a1, a2]) and ids_da_agenda(client) == [b]
    assert situacao(banco, pedido_pet1) == situacao(banco, pedido_pet1_outro) == "encerrado_clinica"
    assert situacao(banco, pendente_pet1) == "cancelado"
    assert situacao(banco, pedido_pet2) == "aprovado"
    assert situacao(banco, pedido_outra_clinica) == "aprovado"
    with Session(banco) as db:
        assert db.query(ClinicPetLinkRequest).count() == 5  # nenhum pedido foi apagado
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(2)).status_code == 200


def test_restaurar_nao_devolve_o_vinculo(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(1))

    assert client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1)).status_code == 200
    assert situacao(banco, pedido) == "encerrado_clinica"
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes?cadastrados=true", headers=clinica(1)).json() == []
    visto = client.get(f"{ROTA}/pacientes", headers=clinica(1)).json()
    assert [p["linked_pet_id"] for p in visto] == [None]  # volta como ficha da clínica, sem o pet
    # novo acesso só com novo pedido aprovado
    assert client.post(f"{ROTA}/agendamentos", headers=clinica(1), json=dict(
        pet_name="Luna", species="Gato", tutor="Tutor Um", phone="62999990001", service="Consulta",
        time="10:00", pet_id=1)).status_code == 404


def test_restaurar_paciente_traz_so_os_arquivados_junto_com_ele(client, banco):
    a1 = atender(client, pet_name="Rex", tutor_nome="Ana")
    a2 = atender(client, pet_name="Rex", tutor_nome="Ana", data="2026-10-29")
    antigo = atender(client, pet_name="Rex", tutor_nome="Ana", data="2026-10-30")
    client.delete(f"{ROTA}/agendamentos/{antigo}", headers=clinica(1))        # arquivado antes, sozinho
    client.delete(f"{ROTA}/pacientes/{a1}", headers=clinica(1))               # o paciente inteiro

    assert sorted(ids_dos_arquivados(client)) == sorted([a1, a2, antigo])
    assert client.post(f"{ROTA}/agendamentos/{a1}/restaurar?paciente=true", headers=clinica(1)).status_code == 200
    assert sorted(ids_da_agenda(client)) == sorted([a1, a2])
    assert ids_dos_arquivados(client) == [antigo]
    # sem o parâmetro, volta um só
    client.delete(f"{ROTA}/pacientes/{a1}", headers=clinica(1))
    assert client.post(f"{ROTA}/agendamentos/{a1}/restaurar", headers=clinica(1)).status_code == 200
    assert ids_da_agenda(client) == [a1]


def test_dois_pets_homonimos_com_tutores_homonimos_arquivar_um_nao_toca_o_outro(client, banco):
    # Pet 1 (tutor 1) e pet 3 (tutor 2) têm o mesmo nome; os tutores têm o mesmo nome na ficha da clínica.
    p1 = vincular(banco, 1, 1)
    p3 = vincular(banco, 1, 3)
    a1 = atender(client, pet_id=1, pet_name="Luna", tutor_nome="Maria")
    a3 = atender(client, pet_id=3, pet_name="Luna", tutor_nome="Maria")
    sem_pet = atender(client, pet_name="Luna", tutor_nome="Maria")            # ficha sem pet_id, mesmo nome

    client.delete(f"{ROTA}/pacientes/{a1}", headers=clinica(1))

    assert ids_dos_arquivados(client) == [a1]
    assert sorted(ids_da_agenda(client)) == sorted([a3, sem_pet])
    assert situacao(banco, p1) == "encerrado_clinica" and situacao(banco, p3) == "aprovado"
    assert client.get(f"{ROTA}/pacientes/3", headers=clinica(1)).status_code == 200

    # arquivar a ficha sem pet_id não pega os atendimentos que têm pet_id, nem encerra o vínculo do pet 3
    client.delete(f"{ROTA}/pacientes/{sem_pet}", headers=clinica(1))
    assert ids_da_agenda(client) == [a3]
    assert situacao(banco, p3) == "aprovado"


def test_ficha_sem_pet_agrupa_por_nome_e_so_cancela_o_pedido_dela(client, banco):
    a1 = atender(client, pet_name="Rex", tutor_nome="Ana")
    a2 = atender(client, pet_name=" rex ", tutor_nome="ANA", data="2026-10-29")
    outra = atender(client, pet_name="Rex", tutor_nome="Beto")
    pendente = vincular(banco, 1, 2, "pendente", local=str(a1))
    de_outro_paciente = vincular(banco, 1, 3, "pendente", local=str(outra))

    client.delete(f"{ROTA}/pacientes/{a2}", headers=clinica(1))

    assert sorted(ids_dos_arquivados(client)) == sorted([a1, a2]) and ids_da_agenda(client) == [outra]
    assert situacao(banco, pendente) == "cancelado"
    assert situacao(banco, de_outro_paciente) == "pendente"


def test_clinica_nao_arquiva_paciente_de_outra_clinica(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    assert client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(2)).status_code == 404
    assert arquivado_em(banco, a) is None
    assert situacao(banco, pedido) == "aprovado"
    assert client.put(f"{ROTA}/pacientes/{a}", headers=clinica(2), json={"name": "Invasão"}).status_code == 200
    with Session(banco) as db:
        assert db.get(ClinicAppointment, a).pet_name == "Luna"


def test_arquivar_nao_tira_nada_do_que_o_tutor_ve(client, banco):
    vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    client.post(f"{ROTA}/atendimentos/{a}/concluir", headers=clinica(1), json={"diagnostico": "Ok", "peso": 5.0})
    visto_antes = client.get(f"/api/v1/pets/1", headers=tutor(1)).json()
    pedidos_antes = client.get(TUTOR_ROTA, headers=tutor(1)).json()

    client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(1))

    assert client.get(f"/api/v1/pets/1", headers=tutor(1)).json() == visto_antes  # prontuário e vacinas ficam
    assert len(visto_antes["medical_records"]) == 2
    depois = client.get(TUTOR_ROTA, headers=tutor(1)).json()
    assert len(depois) == len(pedidos_antes) == 1
    assert depois[0]["status"] == "encerrado_clinica" and depois[0]["pet_name"] == "Luna" and depois[0]["pet_id"] == 1


def test_linha_antiga_com_as_colunas_novas_nulas_funciona(client, banco):
    with Session(banco) as db:
        db.execute(text("UPDATE clinics SET sessao_versao = NULL"))
        db.execute(text("UPDATE clinic_appointments SET arquivado_em = NULL"))
        db.commit()
    a = atender(client)
    assert ids_da_agenda(client) == [a]                    # token sem "sv" e clínica com a coluna nula entram
    assert client.get(f"{ROTA}/pacientes", headers=clinica(1)).status_code == 200
    entrou = client.post(f"{ROTA}/login", json={"email": "um@example.com", "senha": "senha123"})
    assert entrou.status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers={"Authorization": "Bearer " + entrou.json()["access_token"]}).status_code == 200
    assert client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1)).status_code == 204
    assert ids_dos_arquivados(client) == [a]


def test_banco_antigo_ganha_as_duas_colunas_ao_iniciar(banco_vazio, monkeypatch):
    import app.main as servidor

    Base.metadata.create_all(banco_vazio)
    with banco_vazio.begin() as conexao:
        conexao.execute(text("ALTER TABLE clinic_appointments DROP COLUMN arquivado_em"))
        conexao.execute(text("ALTER TABLE clinics DROP COLUMN sessao_versao"))
        conexao.execute(
            text("INSERT INTO clinics (id, nome, email, senha_hash) VALUES (1, 'De Antes', 'antes@example.com', :h)"),
            {"h": get_password_hash("senha123")},
        )
        conexao.execute(text(
            "INSERT INTO clinic_appointments (clinic_id, pet_name, species, tutor, phone, service, date, time, status) "
            "VALUES (1, 'Rex', 'Cão', 'Ana', '62999990001', 'Consulta', '2026-10-28', '09:30', 'Confirmado')"))
    assert "arquivado_em" not in {c["name"] for c in inspect(banco_vazio).get_columns("clinic_appointments")}
    assert "sessao_versao" not in {c["name"] for c in inspect(banco_vazio).get_columns("clinics")}

    monkeypatch.setattr(servidor, "engine", banco_vazio)
    with TestClient(app) as cliente:  # entrar no bloco é subir o servidor
        assert "arquivado_em" in {c["name"] for c in inspect(banco_vazio).get_columns("clinic_appointments")}
        assert "sessao_versao" in {c["name"] for c in inspect(banco_vazio).get_columns("clinics")}
        entrou = cliente.post(f"{ROTA}/login", json={"email": "antes@example.com", "senha": "senha123"})
        assert entrou.status_code == 200
        sessao = {"Authorization": "Bearer " + entrou.json()["access_token"]}
        agenda = cliente.get(f"{ROTA}/agendamentos", headers=sessao).json()
        assert [a["pet_name"] for a in agenda] == ["Rex"] and agenda[0]["arquivado_em"] is None
        assert cliente.delete(f"{ROTA}/agendamentos/{agenda[0]['id']}", headers=sessao).status_code == 204
        assert cliente.get(f"{ROTA}/agendamentos", headers=sessao).json() == []


# ---------------------------------------------------------------------------------------------
# 2. Desfazer o vínculo
# ---------------------------------------------------------------------------------------------

def _rotas_da_clinica(client, headers, pet_id=1):
    """Tudo que a clínica consegue ler sobre pacientes e pedidos, como texto."""
    caminhos = [
        "/agendamentos", "/agendamentos/arquivados", "/pacientes", "/pacientes?cadastrados=true",
        f"/pacientes/{pet_id}", f"/pacientes/{pet_id}/atendimentos", "/solicitacoes-vinculo",
    ]
    respostas = {c: client.get(ROTA + c, headers=headers) for c in caminhos}
    return {c: (r.status_code, r.text) for c, r in respostas.items()}


def test_tutor_desfaz_e_a_clinica_perde_leitura_e_escrita(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 200

    resposta = client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1))

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["status"] == "desfeito" and resposta.json()["id"] == pedido
    assert situacao(banco, pedido) == "desfeito"
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes/1/atendimentos", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes?cadastrados=true", headers=clinica(1)).json() == []
    # escrita: novo atendimento e troca de pet exigem vínculo
    novo = dict(pet_name="Luna", species="Gato", tutor="Tutor Um", phone="62999990001", service="Consulta",
                time="10:00", pet_id=1)
    assert client.post(f"{ROTA}/agendamentos", headers=clinica(1), json=novo).status_code == 404
    outro = atender(client)
    assert client.put(f"{ROTA}/agendamentos/{outro}", headers=clinica(1), json={"pet_id": 1}).status_code == 404
    # concluir um atendimento antigo não escreve mais no pet do tutor
    with Session(banco) as db:
        antes = (db.get(Pet, 1).peso, db.query(MedicalRecord).count())
    concluido = client.post(f"{ROTA}/atendimentos/{a}/concluir", headers=clinica(1),
                            json={"diagnostico": "X", "peso": 9.9, "vacina_aplicada": "V10"})
    assert concluido.status_code == 200
    with Session(banco) as db:
        assert (db.get(Pet, 1).peso, db.query(MedicalRecord).count()) == antes
        assert db.get(Pet, 1).vaccines == []


def test_clinica_mantem_os_atendimentos_que_ela_registrou_sem_o_elo_com_o_pet(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    assert client.get(f"{ROTA}/agendamentos", headers=clinica(1)).json()[0]["pet_id"] == 1
    client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1))

    agenda = client.get(f"{ROTA}/agendamentos", headers=clinica(1)).json()
    assert [x["id"] for x in agenda] == [a]
    assert agenda[0]["pet_name"] == "Luna" and agenda[0]["tutor"] == "Tutor Um" and agenda[0]["peso"] == 4.2
    assert agenda[0]["pet_id"] is None
    # editar a própria ficha continua valendo e não apaga o elo guardado
    assert client.put(f"{ROTA}/agendamentos/{a}", headers=clinica(1),
                      json={"notes": "retorno", "pet_id": None}).status_code == 200
    assert client.put(f"{ROTA}/agendamentos/{a}", headers=clinica(1),
                      json={"notes": "retorno 2", "pet_id": 1}).status_code == 200
    with Session(banco) as db:
        assert db.get(ClinicAppointment, a).pet_id == 1 and db.get(ClinicAppointment, a).notes == "retorno 2"


def test_depois_de_desfazer_nenhuma_rota_da_clinica_devolve_dado_atual_do_pet(client, banco):
    pedido = vincular(banco, 1, 1)
    atender(client, pet_id=1)
    atender(client, pet_id=1, data="2026-10-29")
    antes = _rotas_da_clinica(client, clinica(1))
    assert FOTO_ANTIGA in antes["/pacientes"][1] and "Tutor Um" in antes["/pacientes"][1]   # o teste enxerga o vazamento

    client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1))
    with Session(banco) as db:  # o tutor muda tudo depois
        pet = db.get(Pet, 1)
        pet.nome, pet.foto_url, pet.peso, pet.raca = "Nome Novo Do Pet", "https://example.com/nova.jpg", 9.9, "Raça Nova"
        db.get(User, 1).nome = "Tutor Renomeado"
        db.commit()

    depois = _rotas_da_clinica(client, clinica(1))
    for caminho, (codigo_http, corpo) in depois.items():
        proibidos = ["nova.jpg", "9.9", "Raça Nova", "Tutor Renomeado", FOTO_ANTIGA, "5.5 kg", "SRD"]
        if caminho != "/solicitacoes-vinculo":  # o contrato deixa nome e espécie na lista de pedidos
            proibidos.append("Nome Novo Do Pet")
        for proibido in proibidos:
            assert proibido not in corpo, (caminho, proibido)
    lista = json.loads(depois["/pacientes"][1])
    assert len(lista) == 1 and lista[0]["linked_pet_id"] is None
    assert lista[0]["name"] == "Luna" and lista[0]["tutor"] == "Tutor Um" and lista[0]["photo"] is None
    assert lista[0]["weight"] == "4.2 kg" and len(lista[0]["history"]) == 2   # só o que está no atendimento
    pedidos = json.loads(depois["/solicitacoes-vinculo"][1])
    assert pedidos[0]["status"] == "desfeito"
    assert pedidos[0]["pet_id"] is None and pedidos[0]["tutor_name"] is None and pedidos[0]["pet_photo"] is None


def test_desfazer_so_o_dono_do_pet_e_so_pedido_aprovado(client, banco):
    aprovado = vincular(banco, 1, 1)
    pendente = vincular(banco, 1, 2, "pendente")
    recusado = vincular(banco, 1, 2, "recusado")
    # quem não é o dono (outro tutor, clínica, sem login) não desfaz
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer", headers=tutor(2)).status_code == 403
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer", headers=clinica(1)).status_code == 403
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer", headers=clinica(2)).status_code == 403
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer").status_code == 401
    assert situacao(banco, aprovado) == "aprovado"
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 200
    # só "aprovado" muda
    assert client.post(f"{TUTOR_ROTA}/{pendente}/desfazer", headers=tutor(1)).status_code == 409
    assert client.post(f"{TUTOR_ROTA}/{recusado}/desfazer", headers=tutor(1)).status_code == 409
    assert client.post(f"{TUTOR_ROTA}/99999/desfazer", headers=tutor(1)).status_code == 404
    assert (situacao(banco, pendente), situacao(banco, recusado)) == ("pendente", "recusado")
    # o dono desfaz uma vez; a segunda já encontra o pedido mudado
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer", headers=tutor(1)).status_code == 200
    assert client.post(f"{TUTOR_ROTA}/{aprovado}/desfazer", headers=tutor(1)).status_code == 409


def test_desfazer_encerra_todos_os_aprovados_e_pendentes_do_par_e_so_eles(client, banco):
    aprovado_1 = vincular(banco, 1, 1)
    aprovado_2 = vincular(banco, 1, 1)
    pendente = vincular(banco, 1, 1, "pendente")
    recusado = vincular(banco, 1, 1, "recusado")
    outro_pet = vincular(banco, 1, 2)
    outra_clinica = vincular(banco, 2, 1)
    pendente_outra_clinica = vincular(banco, 2, 1, "pendente")

    assert client.post(f"{TUTOR_ROTA}/{aprovado_2}/desfazer", headers=tutor(1)).status_code == 200

    assert [situacao(banco, i) for i in (aprovado_1, aprovado_2, pendente, recusado)] == \
        ["desfeito", "desfeito", "cancelado", "recusado"]
    assert [situacao(banco, i) for i in (outro_pet, outra_clinica, pendente_outra_clinica)] == \
        ["aprovado", "aprovado", "pendente"]
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(2)).status_code == 200
    assert client.get(f"{ROTA}/pacientes/2", headers=clinica(1)).status_code == 200


def test_dois_cliques_ao_mesmo_tempo_em_desfazer_valem_um_so(client, banco):
    pedido = vincular(banco, 1, 1)
    barreira = threading.Barrier(2, timeout=30)
    passou = threading.local()

    def segurar(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("UPDATE") and "clinic_pet_link_requests" in statement \
                and not getattr(passou, "sim", False):
            passou.sim = True
            barreira.wait()  # os dois já leram "aprovado"; nenhum gravou ainda

    event.listen(banco, "before_cursor_execute", segurar)
    try:
        respostas = ao_mesmo_tempo(
            lambda: client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1)),
            lambda: client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1)),
        )
    finally:
        event.remove(banco, "before_cursor_execute", segurar)
    assert sorted(r.status_code for r in respostas) == [200, 409], [r.text for r in respostas]
    assert situacao(banco, pedido) == "desfeito"


def test_novo_pedido_aprovado_devolve_o_acesso_e_o_elo_guardado(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1))
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1),
                       json={"pet_identifier": codigo(banco, 1)}).status_code == 429   # espera de 7 dias
    envelhecer(banco, pedido, 8)

    novo = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)})
    assert novo.status_code == 201 and novo.json()["status"] == "pendente" and novo.json()["id"] != pedido
    assert client.post(f"{TUTOR_ROTA}/{novo.json()['id']}/responder", headers=tutor(1), json={"acao": "aprovar"}).status_code == 200

    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers=clinica(1)).json()[0]["pet_id"] == 1
    assert situacao(banco, pedido) == "desfeito"  # o antigo não renasce


def test_atendimento_arquivado_nao_volta_a_se_ligar_ao_pet_na_aprovacao(client, banco):
    a_ativo = atender(client, pet_name="Luna", tutor_nome="Tutor Um")
    a_arquivado = atender(client, pet_name="Luna", tutor_nome="Tutor Um", data="2026-10-30")
    client.delete(f"{ROTA}/agendamentos/{a_arquivado}", headers=clinica(1))
    pedido = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)}).json()["id"]
    client.post(f"{TUTOR_ROTA}/{pedido}/responder", headers=tutor(1), json={"acao": "aprovar"})
    with Session(banco) as db:
        # o tutor do teste não tem os dados iguais aos da ficha; o que importa é o arquivado não ter pet_id
        assert db.get(ClinicAppointment, a_arquivado).pet_id is None
        assert db.get(ClinicAppointment, a_ativo) is not None


# ---------------------------------------------------------------------------------------------
# 3. Pedido só por código
# ---------------------------------------------------------------------------------------------

def test_numero_do_pet_responde_igual_a_codigo_inexistente(client, banco):
    inexistente = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": "0" * 32})
    for numero in ("1", "2", "3", " 1 "):
        r = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": numero})
        assert r.status_code == 404
        assert (r.status_code, r.json()) == (inexistente.status_code, inexistente.json())
    with Session(banco) as db:
        assert db.query(ClinicPetLinkRequest).count() == 0
    # pedaço do código também não vale
    parcial = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)[:12]})
    assert parcial.status_code == 404


def test_antes_da_aprovacao_a_clinica_ve_so_nome_e_especie(client, banco):
    r = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1),
                    json={"pet_identifier": codigo(banco, 1), "local_patient_id": "7", "mensagem": "oi"})
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["status"] == "pendente" and corpo["pet_name"] == "Luna" and corpo["pet_species"] == "Gato"
    assert corpo["pet_id"] is None and corpo["pet_breed"] is None and corpo["pet_photo"] is None
    assert corpo["tutor_name"] is None
    for dado in ("Tutor Um", "SRD", FOTO_ANTIGA, codigo(banco, 1)):
        assert dado not in r.text
    # repetir o pedido pendente devolve o mesmo, com a mesma proteção
    de_novo = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)})
    assert de_novo.json()["id"] == corpo["id"] and de_novo.json()["tutor_name"] is None and de_novo.json()["pet_id"] is None


@pytest.mark.parametrize("estado", ["pendente", "recusado", "desfeito", "cancelado", "encerrado_clinica"])
def test_lista_da_clinica_so_mostra_nome_e_especie_fora_do_aprovado(client, banco, estado):
    vincular(banco, 1, 1, estado)
    item = client.get(f"{ROTA}/solicitacoes-vinculo", headers=clinica(1)).json()[0]
    assert item["status"] == estado and item["pet_name"] == "Luna" and item["pet_species"] == "Gato"
    assert item["pet_id"] is None and item["pet_breed"] is None and item["pet_photo"] is None and item["tutor_name"] is None


def test_lista_da_clinica_mostra_tudo_so_no_aprovado_e_a_lista_do_tutor_nao_muda(client, banco):
    pedido = vincular(banco, 1, 1)
    item = client.get(f"{ROTA}/solicitacoes-vinculo", headers=clinica(1)).json()[0]
    assert (item["pet_id"], item["pet_breed"], item["pet_photo"], item["tutor_name"]) == (1, "SRD", FOTO_ANTIGA, "Tutor Um")
    # o tutor continua vendo o pedido completo, em qualquer estado
    for estado in ("pendente", "aprovado", "desfeito"):
        with Session(banco) as db:
            db.get(ClinicPetLinkRequest, pedido).status = estado
            db.commit()
        dele = client.get(TUTOR_ROTA, headers=tutor(1)).json()[0]
        assert dele["status"] == estado and dele["pet_id"] == 1 and dele["pet_breed"] == "SRD"
        assert dele["pet_photo"] == FOTO_ANTIGA and dele["tutor_name"] == "Tutor Um" and dele["clinic_name"] == "Clínica Um"


def test_resposta_do_tutor_ao_pedido_continua_igual(client, banco):
    pedido = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)}).json()["id"]
    r = client.post(f"{TUTOR_ROTA}/{pedido}/responder", headers=tutor(1), json={"acao": "aprovar"})
    assert r.status_code == 200 and r.json()["pet_id"] == 1 and r.json()["tutor_name"] == "Tutor Um"
    depois = client.get(f"{ROTA}/solicitacoes-vinculo", headers=clinica(1)).json()[0]
    assert depois["status"] == "aprovado" and depois["pet_id"] == 1 and depois["tutor_name"] == "Tutor Um"


def test_limite_de_20_pedidos_por_hora_conta_tambem_os_codigos_errados(client, banco):
    certo = codigo(banco, 1)
    for i in range(15):
        assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1),
                           json={"pet_identifier": f"errado{i}"}).status_code == 404
    for _ in range(5):
        assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": certo}).status_code == 201
    bloqueado = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": certo})
    assert bloqueado.status_code == 429
    assert bloqueado.headers["Retry-After"] == "3600"
    assert "Espere" in bloqueado.json()["detail"] and "pedidos" in bloqueado.json()["detail"]
    # com o limite cheio, um código errado também é barrado (não dá para testar de graça)
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": "outro"}).status_code == 429
    # o limite é de cada clínica
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(2), json={"pet_identifier": certo}).status_code == 201
    vinculo_limiter.reset("vinculo:1")
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": certo}).status_code == 201


# ---------------------------------------------------------------------------------------------
# 4. Senha atual (só a parte do servidor; os testes completos estão em test_clinica_senha_atual.py)
# ---------------------------------------------------------------------------------------------

def test_trocar_email_ou_senha_pede_a_senha_atual(client, banco):
    sessao = {"Authorization": "Bearer " + client.post(
        f"{ROTA}/login", json={"email": "um@example.com", "senha": "senha123"}).json()["access_token"]}
    assert client.put(f"{ROTA}/perfil", headers=sessao, json={"email": "novo@example.com"}).status_code == 400
    assert client.put(f"{ROTA}/perfil", headers=sessao, json={"senha": "outra12345"}).status_code == 400
    assert client.put(f"{ROTA}/perfil", headers=sessao,
                      json={"senha": "outra12345", "senha_atual": "errada"}).status_code == 400
    assert client.put(f"{ROTA}/perfil", headers=sessao, json={"nome": "Sem senha"}).status_code == 200
    assert client.put(f"{ROTA}/perfil", headers=sessao,
                      json={"senha": "outra12345", "senha_atual": "senha123"}).status_code == 200
    # a sessão aberta antes da troca é encerrada
    assert client.get(f"{ROTA}/agendamentos", headers=sessao).status_code == 401
    assert client.post(f"{ROTA}/login", json={"email": "um@example.com", "senha": "outra12345"}).status_code == 200


# ---------------------------------------------------------------------------------------------
# Correções da revisão (P1b)
# ---------------------------------------------------------------------------------------------

# A1. Arquivar paciente: número de ficha local e pet cadastrado são coisas separadas

def test_a1_numero_sem_pet_true_e_sempre_atendimento_da_propria_clinica(client, banco):
    rex = atender(client, pet_name="Rex", tutor_nome="Ana")      # atendimento 1, sem pet
    mimi = atender(client, pet_name="Mimi", tutor_nome="Bia")    # atendimento 2, sem pet
    pedido_thor = vincular(banco, 1, 2)                           # o pet 2 tem o mesmo número do atendimento 2
    de_outra_clinica = atender(client, clinica(2), pet_name="Zeca", tutor_nome="Caio")

    for numero in (de_outra_clinica, 9999, "abc", "0"):
        resposta = client.delete(f"{ROTA}/pacientes/{numero}", headers=clinica(1))
        assert resposta.status_code == 404, (numero, resposta.text)
    assert arquivado_em(banco, de_outra_clinica) is None
    assert situacao(banco, pedido_thor) == "aprovado"
    assert sorted(ids_da_agenda(client)) == sorted([rex, mimi])

    # número de ficha de verdade continua arquivando só aquela ficha
    assert client.delete(f"{ROTA}/pacientes/{rex}", headers=clinica(1)).status_code == 200
    assert ids_da_agenda(client) == [mimi] and situacao(banco, pedido_thor) == "aprovado"
    # e um pedido pendente de outra ficha local não é cancelado por número solto
    pendente = vincular(banco, 1, 3, "pendente", local="777")
    assert client.delete(f"{ROTA}/pacientes/777", headers=clinica(1)).status_code == 404
    assert situacao(banco, pendente) == "pendente"


def test_a1_pet_cadastrado_so_por_pet_true_e_nunca_pega_o_atendimento_de_mesmo_numero(client, banco):
    atender(client, pet_name="Rex", tutor_nome="Ana")
    mimi = atender(client, pet_name="Mimi", tutor_nome="Bia")    # atendimento 2
    pedido_thor = vincular(banco, 1, 2)                           # pet 2 aprovado
    pendente_thor = vincular(banco, 1, 2, "pendente")
    outra_clinica = vincular(banco, 2, 2)

    resposta = client.delete(f"{ROTA}/pacientes/2?pet=true", headers=clinica(1))

    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["arquivados"] == 0
    assert arquivado_em(banco, mimi) is None                      # o atendimento 2 é de outro animal: intocado
    assert situacao(banco, pedido_thor) == "encerrado_clinica" and situacao(banco, pendente_thor) == "cancelado"
    assert situacao(banco, outra_clinica) == "aprovado"
    assert client.get(f"{ROTA}/pacientes/2", headers=clinica(1)).status_code == 404
    assert client.get(f"{ROTA}/pacientes/2", headers=clinica(2)).status_code == 200


def test_a1_pet_true_arquiva_so_os_atendimentos_daquele_pet(client, banco):
    vincular(banco, 1, 1)
    atender(client, pet_name="Zeca", tutor_nome="Caio")            # só para o número do pet não coincidir com o do atendimento
    do_pet = atender(client, pet_id=1)
    do_pet_2 = atender(client, pet_id=1, data="2026-10-29")
    outro_pet = vincular(banco, 1, 2)
    do_outro = atender(client, pet_id=2, pet_name="Thor")
    sem_pet = atender(client, pet_name="Luna", tutor_nome="Tutor Um")   # mesmo nome, sem pet_id

    resposta = client.delete(f"{ROTA}/pacientes/1?pet=true", headers=clinica(1))

    assert resposta.status_code == 200 and resposta.json()["arquivados"] == 2
    assert sorted(ids_dos_arquivados(client)) == sorted([do_pet, do_pet_2])
    assert len(ids_da_agenda(client)) == 3 and do_outro in ids_da_agenda(client) and sem_pet in ids_da_agenda(client)
    assert situacao(banco, outro_pet) == "aprovado"


def test_a1_pet_true_sem_vinculo_e_pet_inexistente_respondem_igual_e_nada_muda(client, banco):
    pedido = vincular(banco, 2, 3)                                 # o pet 3 só é da clínica 2
    atender(client, pet_name="Rex", tutor_nome="Ana")
    sem_vinculo = client.delete(f"{ROTA}/pacientes/3?pet=true", headers=clinica(1))
    inexistente = client.delete(f"{ROTA}/pacientes/9999?pet=true", headers=clinica(1))
    assert sem_vinculo.status_code == inexistente.status_code == 404
    assert sem_vinculo.json() == inexistente.json()
    assert situacao(banco, pedido) == "aprovado"
    assert len(ids_da_agenda(client)) == 1
    # pedido só pendente também não dá direito a mexer no pet
    pendente = vincular(banco, 1, 2, "pendente")
    assert client.delete(f"{ROTA}/pacientes/2?pet=true", headers=clinica(1)).status_code == 404
    assert situacao(banco, pendente) == "pendente"


# B1. Pet sem vínculo e pet inexistente respondem igual

def test_b1_pet_sem_vinculo_e_pet_inexistente_respondem_igual(client, banco):
    vincular(banco, 1, 1)
    meu = atender(client, pet_id=1)
    novo = dict(pet_name="Luna", species="Gato", tutor="Tutor Dois", phone="62999990002", service="Consulta", time="10:00")

    def par(pedido):
        sem_vinculo, inexistente = pedido(3), pedido(9999)         # pet 3 existe, mas não é desta clínica
        assert sem_vinculo.status_code == inexistente.status_code == 404, (sem_vinculo.text, inexistente.text)
        assert sem_vinculo.json() == inexistente.json()

    par(lambda p: client.post(f"{ROTA}/agendamentos", headers=clinica(1), json={**novo, "pet_id": p}))
    par(lambda p: client.post(f"{ROTA}/atendimentos", headers=clinica(1), json={**novo, "pet_id": p}))
    par(lambda p: client.post(f"{ROTA}/pacientes/{p}/atendimentos", headers=clinica(1), json=novo))
    par(lambda p: client.put(f"{ROTA}/agendamentos/{meu}", headers=clinica(1), json={"pet_id": p}))
    par(lambda p: client.get(f"{ROTA}/pacientes/{p}", headers=clinica(1)))
    par(lambda p: client.get(f"{ROTA}/pacientes/{p}/atendimentos", headers=clinica(1)))


# B2. Trocar o e-mail encerra as sessões antigas

def test_b2_trocar_o_email_encerra_as_sessoes_abertas(client, banco):
    def entrar(email, senha="senha123"):
        r = client.post(f"{ROTA}/login", json={"email": email, "senha": senha})
        assert r.status_code == 200, r.text
        return {"Authorization": "Bearer " + r.json()["access_token"]}

    sessao = entrar("um@example.com")
    outra_sessao = entrar("um@example.com")
    # mudar só o nome não encerra nada
    assert client.put(f"{ROTA}/perfil", headers=sessao, json={"nome": "Nome Novo"}).status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers=outra_sessao).status_code == 200
    # trocar o e-mail encerra todas as sessões abertas antes
    assert client.put(f"{ROTA}/perfil", headers=sessao,
                      json={"email": "novo@example.com", "senha_atual": "senha123"}).status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers=sessao).status_code == 401
    assert client.get(f"{ROTA}/agendamentos", headers=outra_sessao).status_code == 401
    assert client.get(f"{ROTA}/agendamentos", headers=entrar("novo@example.com")).status_code == 200
    # trocar e-mail e senha juntos sobe a versão e continua funcionando depois
    nova = entrar("novo@example.com")
    assert client.put(f"{ROTA}/perfil", headers=nova, json={
        "email": "outro@example.com", "senha": "outra12345", "senha_atual": "senha123"}).status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers=nova).status_code == 401
    assert client.get(f"{ROTA}/agendamentos", headers=entrar("outro@example.com", "outra12345")).status_code == 200
    # repetir o mesmo e-mail (só outra caixa) não é troca e não encerra
    atual = entrar("outro@example.com", "outra12345")
    assert client.put(f"{ROTA}/perfil", headers=atual, json={"email": "OUTRO@example.com"}).status_code == 200
    assert client.get(f"{ROTA}/agendamentos", headers=atual).status_code == 200


# B3. Sem pedido repetido; espera de 7 dias depois de recusa ou de vínculo desfeito

def _pedidos_da_clinica(banco, clinic_id=1, pet_id=1):
    with Session(banco) as db:
        return db.query(ClinicPetLinkRequest).filter_by(clinic_id=clinic_id, pet_id=pet_id).count()


def test_b3_ja_aprovado_ou_pendente_devolve_o_pedido_que_existe(client, banco):
    aprovado = vincular(banco, 1, 1)
    resposta = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)})
    assert resposta.status_code == 201 and resposta.json()["id"] == aprovado and resposta.json()["status"] == "aprovado"
    assert _pedidos_da_clinica(banco) == 1

    pendente = vincular(banco, 1, 2, "pendente")
    resposta = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 2)})
    assert resposta.json()["id"] == pendente and resposta.json()["status"] == "pendente"
    assert _pedidos_da_clinica(banco, pet_id=2) == 1
    # a outra clínica pode pedir normalmente
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(2),
                       json={"pet_identifier": codigo(banco, 1)}).json()["id"] != aprovado


@pytest.mark.parametrize("estado", ["recusado", "desfeito"])
def test_b3_depois_de_recusado_ou_desfeito_so_pede_de_novo_apos_7_dias(client, banco, estado):
    from datetime import datetime, timedelta, timezone
    pedido = vincular(banco, 1, 1, estado)
    pedir = lambda c=1, pet=1: client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(c),
                                           json={"pet_identifier": codigo(banco, pet)})
    bloqueado = pedir()
    assert bloqueado.status_code == 429, bloqueado.text
    espera = int(bloqueado.headers["Retry-After"])
    assert 6 * 86400 < espera <= 7 * 86400
    assert "7 dias" in bloqueado.json()["detail"]
    assert _pedidos_da_clinica(banco) == 1
    # outro pet e outra clínica não são afetados
    assert pedir(pet=2).status_code == 201
    assert pedir(c=2).status_code == 201

    def envelhecer(dias):
        with Session(banco) as db:
            db.get(ClinicPetLinkRequest, pedido).atualizado_em = datetime.now(timezone.utc) - timedelta(days=dias)
            db.commit()

    envelhecer(6)
    assert pedir().status_code == 429
    envelhecer(8)
    liberado = pedir()
    assert liberado.status_code == 201 and liberado.json()["status"] == "pendente" and liberado.json()["id"] != pedido


def test_b3_recusado_e_desfeito_usam_o_mesmo_texto(client, banco):
    vincular(banco, 1, 1, "recusado")
    vincular(banco, 1, 2, "desfeito")
    textos = {
        client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, pet)}).json()["detail"]
        for pet in (1, 2)
    }
    assert len(textos) == 1


def test_b3_pedido_cancelado_pela_propria_clinica_nao_cria_espera(client, banco):
    vincular(banco, 1, 1, "cancelado")
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1),
                       json={"pet_identifier": codigo(banco, 1)}).status_code == 201


def test_b3_recusa_pelo_tutor_gera_a_espera(client, banco):
    pedido = client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)}).json()["id"]
    assert client.post(f"{TUTOR_ROTA}/{pedido}/responder", headers=tutor(1), json={"acao": "recusar"}).status_code == 200
    assert client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1),
                       json={"pet_identifier": codigo(banco, 1)}).status_code == 429


# Corridas de arquivar e restaurar (rodam também no PostgreSQL com CLINIC_TEST_DATABASE_URL)

def _segurar_o_primeiro_update(banco, tabela, partes=2):
    barreira = threading.Barrier(partes, timeout=30)
    passou = threading.local()

    def segurar(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("UPDATE") and tabela in statement and not getattr(passou, "sim", False):
            passou.sim = True
            barreira.wait()

    event.listen(banco, "before_cursor_execute", segurar)
    return lambda: event.remove(banco, "before_cursor_execute", segurar)


def test_corrida_dois_cliques_em_arquivar_valem_um_so(client, banco):
    a = atender(client)
    soltar = _segurar_o_primeiro_update(banco, "clinic_appointments")
    try:
        respostas = ao_mesmo_tempo(
            lambda: client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1)),
            lambda: client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1)),
        )
    finally:
        soltar()
    assert sorted(r.status_code for r in respostas) == [204, 404], [r.text for r in respostas]
    assert ids_dos_arquivados(client) == [a]


def test_corrida_dois_cliques_em_restaurar_valem_um_so(client, banco):
    a = atender(client)
    client.delete(f"{ROTA}/agendamentos/{a}", headers=clinica(1))
    soltar = _segurar_o_primeiro_update(banco, "clinic_appointments")
    try:
        respostas = ao_mesmo_tempo(
            lambda: client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1)),
            lambda: client.post(f"{ROTA}/agendamentos/{a}/restaurar", headers=clinica(1)),
        )
    finally:
        soltar()
    assert sorted(r.status_code for r in respostas) == [200, 409], [r.text for r in respostas]
    assert ids_da_agenda(client) == [a]


def test_corrida_arquivar_paciente_e_desfazer_ao_mesmo_tempo_terminam_sem_acesso(client, banco):
    pedido = vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    soltar = _segurar_o_primeiro_update(banco, "clinic_pet_link_requests")
    try:
        respostas = ao_mesmo_tempo(
            lambda: client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(1)),
            lambda: client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1)),
        )
    finally:
        soltar()
    assert all(r.status_code in (200, 409) for r in respostas), [r.text for r in respostas]
    # Vale quem gravou primeiro: se o tutor conseguiu (200) fica "desfeito"; se a clínica chegou antes, o tutor vê 409.
    assert situacao(banco, pedido) == ("desfeito" if respostas[1].status_code == 200 else "encerrado_clinica")
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404


# Vínculo encerrado pela própria clínica (arquivar paciente) não gera a espera de 7 dias

def _pedir_luna(client, banco):
    return client.post(f"{ROTA}/solicitar-vinculo", headers=clinica(1), json={"pet_identifier": codigo(banco, 1)})


@pytest.mark.parametrize("por_pet", [False, True])
def test_clinica_que_arquivou_pede_de_novo_na_hora_e_o_tutor_aprova_outra_vez(client, banco, por_pet):
    pedido = vincular(banco, 1, 1)
    atender(client, pet_name="Zeca", tutor_nome="Caio")            # para o número do pet não coincidir com o do atendimento
    a = atender(client, pet_id=1)
    alvo = "1?pet=true" if por_pet else str(a)
    assert client.delete(f"{ROTA}/pacientes/{alvo}", headers=clinica(1)).status_code == 200
    assert situacao(banco, pedido) == "encerrado_clinica"
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404
    assert client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1)).status_code == 409
    assert client.post(f"{TUTOR_ROTA}/{pedido}/responder", headers=tutor(1), json={"acao": "aprovar"}).status_code != 200

    novo = _pedir_luna(client, banco)
    assert novo.status_code == 201, novo.text
    assert novo.json()["status"] == "pendente" and novo.json()["id"] != pedido
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 404   # só volta com o tutor aprovando
    assert client.post(f"{TUTOR_ROTA}/{novo.json()['id']}/responder", headers=tutor(1),
                       json={"acao": "aprovar"}).status_code == 200
    assert client.get(f"{ROTA}/pacientes/1", headers=clinica(1)).status_code == 200


def test_tutor_que_desfaz_pela_rota_continua_gerando_a_espera(client, banco):
    pedido = vincular(banco, 1, 1)
    assert client.post(f"{TUTOR_ROTA}/{pedido}/desfazer", headers=tutor(1)).status_code == 200
    assert _pedir_luna(client, banco).status_code == 429


def test_arquivar_nao_apaga_a_espera_de_quando_o_tutor_recusou_ou_desfez(client, banco):
    for estado in ("recusado", "desfeito"):
        pedido = vincular(banco, 1, 1, estado)
        a = atender(client, pet_name="Luna", tutor_nome="Tutor Um")
        assert client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(1)).status_code == 200
        assert situacao(banco, pedido) == estado
        assert _pedir_luna(client, banco).status_code == 429


def test_tutor_que_recusa_o_pedido_feito_depois_de_arquivar_gera_a_espera(client, banco):
    vincular(banco, 1, 1)
    a = atender(client, pet_id=1)
    client.delete(f"{ROTA}/pacientes/{a}", headers=clinica(1))
    novo = _pedir_luna(client, banco)
    assert novo.status_code == 201, novo.text
    assert client.post(f"{TUTOR_ROTA}/{novo.json()['id']}/responder", headers=tutor(1),
                       json={"acao": "recusar"}).status_code == 200
    assert _pedir_luna(client, banco).status_code == 429
