"""Aprovação de vínculo: quais atendimentos da clínica passam a ser do pet."""
import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateSchema, DropSchema

from app.api.deps import get_db
from app.core.database import Base
from app.main import app
from app.models.clinic_appointment import ClinicAppointment
from app.models.clinic_link_request import ClinicPetLinkRequest
from app.models.pet import Pet

# Com CLINIC_TEST_DATABASE_URL, roda num esquema descartável de PostgreSQL.
URL_POSTGRES = os.getenv("CLINIC_TEST_DATABASE_URL")
ESQUEMA = "test_vinc_" + uuid4().hex
if URL_POSTGRES:
    engine = create_engine(URL_POSTGRES, connect_args={"options": f"-csearch_path={ESQUEMA}"})
else:
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
Sessao = sessionmaker(autocommit=False, autoflush=False, bind=engine)

SENHA = "senhaExemplo123"
ANA = ("Ana Exemplo", "(62) 99999-0001")
BIA = ("Bia Exemplo", "(62) 99999-0002")


def _db():
    db = Sessao()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture
def client():
    if URL_POSTGRES:
        with engine.begin() as conexao:
            conexao.execute(CreateSchema(ESQUEMA))
    Base.metadata.create_all(bind=engine)
    app.dependency_overrides[get_db] = _db
    yield TestClient(app)
    app.dependency_overrides.pop(get_db, None)
    if URL_POSTGRES:
        with engine.begin() as conexao:
            conexao.execute(DropSchema(ESQUEMA, cascade=True))
    else:
        Base.metadata.drop_all(bind=engine)


def _tutor(client, nome, telefone):
    email = f"{nome.split()[0].lower()}@example.com"
    dados = {"nome": nome, "email": email, "senha": SENHA}
    if telefone:
        dados["telefone"] = telefone
    assert client.post("/auth/register", json=dados).status_code == 201
    token = client.post("/auth/login", json={"email": email, "senha": SENHA}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _clinica(client, nome="alfa"):
    email = f"{nome}@example.com"
    dados = {"nome": f"Clínica {nome}", "email": email, "senha": SENHA, "crmv": "GO-12345"}
    assert client.post("/api/clinicas/register", json=dados).status_code == 201
    token = client.post("/api/clinicas/login", json={"email": email, "senha": SENHA}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _pet(client, tutor, nome):
    r = client.post("/api/v1/pets", headers=tutor, json={"nome": nome, "especie": "Cão"})
    assert r.status_code == 201
    return r.json()["id"]


def _atendimento(client, clinica, pet_name, tutor, phone):
    r = client.post(
        "/api/clinicas/atendimentos",
        headers=clinica,
        json={"pet_name": pet_name, "species": "Cão", "tutor": tutor, "phone": phone,
              "service": "Consulta", "time": "10:00"},
    )
    assert r.status_code == 201
    return r.json()["id"]


def _codigo(pet_id):
    with Sessao() as db:
        return db.get(Pet, pet_id).token_publico


def _pedir(client, clinica, pet_id, local=None):
    r = client.post(
        "/api/clinicas/solicitar-vinculo",
        headers=clinica,
        json={"pet_identifier": _codigo(pet_id), "local_patient_id": None if local is None else str(local)},
    )
    assert r.status_code == 201
    return r.json()["id"]


def _passaram_8_dias(pedido):
    """Depois de recusa ou de vínculo desfeito a clínica espera 7 dias para pedir de novo."""
    with Sessao() as db:
        db.get(ClinicPetLinkRequest, pedido).atualizado_em = datetime.now(timezone.utc) - timedelta(days=8)
        db.commit()


def _responder(client, tutor, pedido, acao="aprovar"):
    return client.post(
        f"/api/v1/pets/solicitacoes-clinica/{pedido}/responder", headers=tutor, json={"acao": acao}
    )


def _ligado(atendimento_id):
    with Sessao() as db:
        return db.get(ClinicAppointment, atendimento_id).pet_id


def test_caso_normal_liga_os_de_mesmo_nome(client):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    indicado = _atendimento(client, clinica, "Thor", *ANA)
    mesmo_nome = _atendimento(client, clinica, " THOR ", "ana  exemplo", "+55 62 99999-0001")
    outro_pet = _atendimento(client, clinica, "Mel", *ANA)

    r = _responder(client, tutor, _pedir(client, clinica, pet, indicado))

    assert r.status_code == 200 and r.json()["status"] == "aprovado"
    assert _ligado(indicado) == pet
    assert _ligado(mesmo_nome) == pet
    assert _ligado(outro_pet) is None


@pytest.mark.parametrize("nome", ["%", "T%", "T_or", "____"])
def test_nome_do_pet_e_comparado_por_inteiro(client, nome):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    do_proprio_tutor = _atendimento(client, clinica, "Thor", *ANA)
    de_outro = _atendimento(client, clinica, "Thor", *BIA)

    pet = _pet(client, tutor, nome)
    assert _responder(client, tutor, _pedir(client, clinica, pet)).status_code == 200

    assert _ligado(do_proprio_tutor) is None
    assert _ligado(de_outro) is None


@pytest.mark.parametrize("nome_na_ficha", ["Mia", "Thorzinho"])
def test_atendimento_indicado_precisa_ter_o_nome_do_pet(client, nome_na_ficha):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    thor = _pet(client, tutor, "Thor")
    mia = _pet(client, tutor, "Mia")
    indicado = _atendimento(client, clinica, nome_na_ficha, *ANA)
    do_thor = _atendimento(client, clinica, "Thor", *ANA)

    assert _responder(client, tutor, _pedir(client, clinica, thor, indicado)).status_code == 200
    assert (_ligado(indicado), _ligado(do_thor)) == (None, thor)

    if nome_na_ficha == "Mia":  # o pedido certo ainda liga
        assert _responder(client, tutor, _pedir(client, clinica, mia, indicado)).status_code == 200
        assert _ligado(indicado) == mia


@pytest.mark.parametrize("segundo_nome", ["Luna", " LUNA "])
def test_tutor_com_dois_pets_de_mesmo_nome_nao_liga_sozinho(client, segundo_nome):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    luna, outra = _pet(client, tutor, "Luna"), _pet(client, tutor, segundo_nome)
    thor = _pet(client, tutor, "Thor")
    primeiro = _atendimento(client, clinica, "Luna", *ANA)
    segundo = _atendimento(client, clinica, "Luna", *ANA)
    do_thor = _atendimento(client, clinica, "Thor", *ANA)

    for pet, local in ((luna, primeiro), (outra, segundo)):
        assert _responder(client, tutor, _pedir(client, clinica, pet, local)).status_code == 200
    assert (_ligado(primeiro), _ligado(segundo)) == (None, None)

    # Os outros pets do mesmo tutor seguem a regra normal.
    assert _responder(client, tutor, _pedir(client, clinica, thor)).status_code == 200
    assert _ligado(do_thor) == thor


def test_pets_de_mesmo_nome_de_tutores_diferentes_ficam_cada_um_com_o_seu(client):
    ana, bia, clinica = _tutor(client, *ANA), _tutor(client, *BIA), _clinica(client)
    thor_ana, thor_bia = _pet(client, ana, "Thor"), _pet(client, bia, "Thor")
    da_ana = _atendimento(client, clinica, "Thor", *ANA)
    da_bia = _atendimento(client, clinica, "Thor", *BIA)

    assert _responder(client, bia, _pedir(client, clinica, thor_bia)).status_code == 200
    assert (_ligado(da_ana), _ligado(da_bia)) == (None, thor_bia)

    assert _responder(client, ana, _pedir(client, clinica, thor_ana)).status_code == 200
    assert (_ligado(da_ana), _ligado(da_bia)) == (thor_ana, thor_bia)


@pytest.mark.parametrize(
    "tutor,phone",
    [BIA, (ANA[0], BIA[1]), (BIA[0], ANA[1]), (ANA[0], "99999-0001")],
    ids=["outro tutor", "outro telefone", "outro nome", "telefone sem DDD"],
)
def test_atendimento_indicado_precisa_ser_do_tutor(client, tutor, phone):
    ana, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, ana, "Thor")
    indicado = _atendimento(client, clinica, "Thor", tutor, phone)

    assert _responder(client, ana, _pedir(client, clinica, pet, indicado)).status_code == 200
    assert _ligado(indicado) is None


def test_tutor_sem_telefone_nao_liga_atendimento_sozinho(client):
    tutor, clinica = _tutor(client, ANA[0], None), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    indicado = _atendimento(client, clinica, "Thor", *ANA)

    r = _responder(client, tutor, _pedir(client, clinica, pet, indicado))
    assert r.status_code == 200 and r.json()["status"] == "aprovado"
    assert _ligado(indicado) is None

    # Com o acesso aprovado, a clínica ainda pode ligar o atendimento ela mesma.
    r = client.put(f"/api/clinicas/atendimentos/{indicado}", headers=clinica, json={"pet_id": pet})
    assert r.status_code == 200
    assert _ligado(indicado) == pet


def test_atendimento_ja_ligado_nao_troca_de_pet(client):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    mel, thor = _pet(client, tutor, "Mel"), _pet(client, tutor, "Thor")
    atendimento = _atendimento(client, clinica, "Thor", *ANA)

    # A clínica, já autorizada, ligou este atendimento à Mel.
    assert _responder(client, tutor, _pedir(client, clinica, mel)).status_code == 200
    r = client.put(f"/api/clinicas/atendimentos/{atendimento}", headers=clinica, json={"pet_id": mel})
    assert r.status_code == 200

    assert _responder(client, tutor, _pedir(client, clinica, thor, atendimento)).status_code == 200
    assert _ligado(atendimento) == mel


def test_atendimento_de_outra_clinica_fica_como_esta(client):
    tutor, alfa, beta = _tutor(client, *ANA), _clinica(client), _clinica(client, "beta")
    pet = _pet(client, tutor, "Thor")
    na_beta = _atendimento(client, beta, "Thor", *ANA)

    assert _responder(client, tutor, _pedir(client, alfa, pet, na_beta)).status_code == 200
    assert _ligado(na_beta) is None


@pytest.mark.parametrize("primeira", ["aprovar", "recusar"])
@pytest.mark.parametrize("segunda", ["aprovar", "recusar"])
def test_pedido_aceita_uma_unica_resposta(client, primeira, segunda):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    pedido = _pedir(client, clinica, pet)
    situacao = _responder(client, tutor, pedido, primeira).json()["status"]
    depois = _atendimento(client, clinica, "Thor", *ANA)

    assert _responder(client, tutor, pedido, segunda).status_code == 409

    lista = client.get("/api/v1/pets/solicitacoes-clinica", headers=tutor).json()
    assert [p["status"] for p in lista] == [situacao]
    assert _ligado(depois) is None


def test_pedido_novo_vale_depois_de_uma_recusa(client):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    atendimento = _atendimento(client, clinica, "Thor", *ANA)

    recusado = _pedir(client, clinica, pet)
    assert _responder(client, tutor, recusado, "recusar").status_code == 200
    assert _ligado(atendimento) is None
    _passaram_8_dias(recusado)
    assert _responder(client, tutor, _pedir(client, clinica, pet)).status_code == 200
    assert _ligado(atendimento) == pet


@pytest.mark.parametrize("local", ["²", "9" * 40, "abc", ""])
def test_numero_de_paciente_invalido_nao_quebra(client, local):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    assert _responder(client, tutor, _pedir(client, clinica, pet, local)).status_code == 200


# --- Lista de pacientes da clínica: "conectado" só quando o atendimento está ligado ---


def _paciente(client, clinica, atendimento_id):
    lista = client.get("/api/clinicas/pacientes", headers=clinica).json()
    return next(p for p in lista if p["id"] == str(atendimento_id))


def test_lista_mostra_conectado_so_com_atendimento_ligado(client):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    atendimento = _atendimento(client, clinica, "thor", *ANA)
    pedido = _pedir(client, clinica, pet, atendimento)
    assert _paciente(client, clinica, atendimento)["linked_pet_id"] is None  # pedido ainda sem resposta

    assert _responder(client, tutor, pedido).status_code == 200
    ficha = _paciente(client, clinica, atendimento)
    assert (ficha["linked_pet_id"], ficha["name"], ficha["tutor"]) == (pet, "Thor", ANA[0])


@pytest.mark.parametrize(
    "conta,na_ficha",
    [((ANA[0], None), ANA), (ANA, ("Ana", ANA[1])), (BIA, ANA)],
    ids=["conta sem telefone", "nome diferente", "outra pessoa aprova"],
)
def test_lista_mantem_os_dados_da_clinica_quando_nao_ligou(client, conta, na_ficha):
    tutor, clinica = _tutor(client, *conta), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    atendimento = _atendimento(client, clinica, "Thor", *na_ficha)

    assert _responder(client, tutor, _pedir(client, clinica, pet, atendimento)).status_code == 200

    ficha = _paciente(client, clinica, atendimento)
    assert ficha["linked_pet_id"] is None
    assert (ficha["name"], ficha["tutor"], ficha["phone"]) == ("Thor", *na_ficha)


def test_pedido_novo_liga_depois_de_corrigir_a_ficha(client):
    tutor, clinica = _tutor(client, *ANA), _clinica(client)
    pet = _pet(client, tutor, "Thor")
    atendimento = _atendimento(client, clinica, "Thor", "Ana", ANA[1])
    pedido = _pedir(client, clinica, pet, atendimento)
    assert _responder(client, tutor, pedido).status_code == 200
    assert _paciente(client, clinica, atendimento)["linked_pet_id"] is None

    r = client.put(f"/api/clinicas/atendimentos/{atendimento}", headers=clinica, json={"tutor": ANA[0]})
    assert r.status_code == 200
    # Com o vínculo já aprovado não nasce pedido novo: o mesmo pedido volta.
    assert _pedir(client, clinica, pet, atendimento) == pedido
    assert _paciente(client, clinica, atendimento)["linked_pet_id"] is None
    # A clínica liga a ficha ao pet pelo próprio atendimento, já que o vínculo está aprovado.
    r = client.put(f"/api/clinicas/atendimentos/{atendimento}", headers=clinica, json={"pet_id": pet})
    assert r.status_code == 200
    assert _paciente(client, clinica, atendimento)["linked_pet_id"] == pet


def test_consulta_de_pets_e_lista_seguem_o_mesmo_vinculo(client):
    tutor, clinica, outra = _tutor(client, *ANA), _clinica(client), _clinica(client, "beta")
    pet = _pet(client, tutor, "Thor")
    ligado = _atendimento(client, clinica, "Thor", *ANA)
    solto = _atendimento(client, clinica, "Thor", "Ana", ANA[1])
    pedido = _pedir(client, clinica, pet, ligado)

    def catalogo(quem):
        return [p["id"] for p in client.get("/api/clinicas/pacientes?cadastrados=true", headers=quem).json()]

    def detalhe(quem, caminho=""):
        return client.get(f"/api/clinicas/pacientes/{pet}{caminho}", headers=quem)

    assert catalogo(clinica) == [] and detalhe(clinica).status_code == 404

    assert _responder(client, tutor, pedido).status_code == 200
    assert catalogo(clinica) == [pet] and detalhe(clinica).status_code == 200
    assert [a["id"] for a in detalhe(clinica, "/atendimentos").json()] == [ligado]
    assert _paciente(client, clinica, ligado)["linked_pet_id"] == pet
    assert _paciente(client, clinica, solto)["linked_pet_id"] is None
    assert catalogo(outra) == [] and detalhe(outra).status_code == 404
    assert detalhe(outra, "/atendimentos").status_code == 404
