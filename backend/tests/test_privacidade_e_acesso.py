from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models.marketplace_listing import MarketplaceListing

engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

SENHA = "senhaSegura123"


@pytest.fixture
def db_session():
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client(db_session):
    app.dependency_overrides[get_db] = lambda: db_session
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def cadastrar(client, email):
    resposta = client.post(
        "/api/v1/auth/register",
        json={"nome": "Tutor Teste", "email": email, "senha": SENHA, "telefone": "11999998888"},
    )
    assert resposta.status_code == 201
    token = client.post("/api/v1/auth/login", json={"email": email, "senha": SENHA}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def tentar(client, email, headers=None):
    return client.post("/api/v1/auth/login", json={"email": email, "senha": "errada"}, headers=headers or {})


@pytest.mark.parametrize("cabecalho", ["x-forwarded-for", "cf-connecting-ip"])
def test_trocar_cabecalho_nao_zera_o_limite_fora_do_render(client, monkeypatch, cabecalho):
    monkeypatch.delenv("RENDER", raising=False)
    codigos = [
        tentar(client, f"ninguem{i}@example.com", {cabecalho: f"203.0.113.{i}"}).status_code
        for i in range(20)
    ]
    assert codigos[:15] == [401] * 15
    assert codigos[15:] == [429] * 5


def test_no_render_o_limite_ignora_x_forwarded_for(client, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    codigos = [
        tentar(
            client,
            f"ninguem{i}@example.com",
            {"cf-connecting-ip": "198.51.100.7", "x-forwarded-for": f"203.0.113.{i}"},
        ).status_code
        for i in range(16)
    ]
    assert codigos[-1] == 429


def test_limite_por_conta_vale_mesmo_mudando_de_origem(client, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    codigos = [
        tentar(client, "alvo@example.com", {"cf-connecting-ip": f"198.51.100.{i}"}).status_code
        for i in range(11)
    ]
    assert codigos == [401] * 10 + [429]


def test_troca_de_senha_exige_a_senha_atual(client):
    headers = cadastrar(client, "dono@example.com")
    sem = client.put("/api/v1/auth/me", json={"senha": "outraSenha456"}, headers=headers)
    errada = client.put(
        "/api/v1/auth/me", json={"senha": "outraSenha456", "senha_atual": "errada"}, headers=headers
    )
    assert sem.status_code == 400
    assert errada.status_code == 400
    certa = client.put(
        "/api/v1/auth/me", json={"senha": "outraSenha456", "senha_atual": SENHA}, headers=headers
    )
    assert certa.status_code == 200
    novo = client.post("/api/v1/auth/login", json={"email": "dono@example.com", "senha": "outraSenha456"})
    assert novo.status_code == 200


def test_descoberta_mostra_so_nome_especie_raca_foto_e_cidade(client):
    dono = cadastrar(client, "dono@example.com")
    client.put("/api/v1/auth/me", json={"cidade": "Recife", "estado": "PE"}, headers=dono)
    pet = client.post(
        "/api/v1/pets",
        json={"nome": "Thor", "especie": "Cão", "raca": "SRD", "microchip": "123456789"},
        headers=dono,
    )
    assert pet.status_code == 201
    outro = cadastrar(client, "outro@example.com")
    lista = client.get("/api/v1/pets/explore", headers=outro).json()
    assert len(lista) == 1
    assert set(lista[0]) == {"id", "nome", "especie", "raca", "foto_url", "tutor_cidade"}
    assert lista[0]["tutor_cidade"] == "Recife, PE"


@pytest.mark.usefixtures("vitrine_ligada")
@pytest.mark.parametrize("extra", [{"tipo": "venda"}, {"preco": 1500}, {"tipo": "adocao", "preco": 10}])
def test_vitrine_recusa_venda(client, extra):
    headers = cadastrar(client, "dono@example.com")
    resposta = client.post(
        "/api/v1/marketplace/listings",
        json={"titulo": "Anúncio de teste", "especie": "Gato", **extra},
        headers=headers,
    )
    assert resposta.status_code == 400


@pytest.mark.usefixtures("vitrine_ligada")
def test_venda_ja_gravada_fica_oculta_e_nao_e_apagada(client, db_session):
    headers = cadastrar(client, "dono@example.com")
    antigo = datetime.now(timezone.utc) - timedelta(days=90)
    anuncio = MarketplaceListing(
        user_id=1,
        titulo="Anúncio antigo de venda",
        especie="Gato",
        tipo="venda",
        preco=500.0,
        status="pending_confirmation",
        criado_em=antigo,
        confirmacao_enviada_em=antigo,
    )
    db_session.add(anuncio)
    db_session.commit()

    assert client.get("/api/v1/marketplace/listings").json() == []
    assert client.get("/api/v1/marketplace/listings?tipo=venda").json() == []
    assert len(client.get("/api/v1/marketplace/listings", headers=headers).json()) == 1
    assert db_session.query(MarketplaceListing).count() == 1
