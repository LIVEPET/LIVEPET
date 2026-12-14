import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models.user import User
from app.models.user_photo import UserPhoto

engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

SENHA = "senhaSegura123"
FOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
ROTA = "/api/v1/auth/me/fotos"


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
    resposta = client.post("/api/v1/auth/register", json={"nome": "Tutor Teste", "email": email, "senha": SENHA})
    assert resposta.status_code == 201
    token = client.post("/api/v1/auth/login", json={"email": email, "senha": SENHA}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_adiciona_lista_na_ordem_e_apaga(client):
    ana = cadastrar(client, "ana@example.com")
    assert client.get(ROTA, headers=ana).json() == []

    primeira = client.post(ROTA, headers=ana, json={"foto": FOTO})
    segunda = client.post(ROTA, headers=ana, json={"foto": FOTO + "AA"})
    assert primeira.status_code == 201
    assert [f["id"] for f in client.get(ROTA, headers=ana).json()] == [primeira.json()["id"], segunda.json()["id"]]

    assert client.delete(f"{ROTA}/{primeira.json()['id']}", headers=ana).status_code == 204
    assert [f["foto"] for f in client.get(ROTA, headers=ana).json()] == [FOTO + "AA"]


def test_limite_de_seis_fotos(client):
    ana = cadastrar(client, "ana@example.com")
    for _ in range(6):
        assert client.post(ROTA, headers=ana, json={"foto": FOTO}).status_code == 201

    setima = client.post(ROTA, headers=ana, json={"foto": FOTO})
    assert setima.status_code == 400
    assert "6 fotos" in setima.json()["detail"]
    assert len(client.get(ROTA, headers=ana).json()) == 6


def test_cada_tutor_so_ve_e_apaga_o_proprio_album(client):
    ana = cadastrar(client, "ana@example.com")
    bia = cadastrar(client, "bia@example.com")
    foto_id = client.post(ROTA, headers=ana, json={"foto": FOTO}).json()["id"]

    assert client.get(ROTA, headers=bia).json() == []
    assert client.delete(f"{ROTA}/{foto_id}", headers=bia).status_code == 404
    assert len(client.get(ROTA, headers=ana).json()) == 1


def test_sem_login_nao_ha_acesso(client):
    assert client.get(ROTA).status_code == 401
    assert client.post(ROTA, json={"foto": FOTO}).status_code == 401
    assert client.delete(f"{ROTA}/1").status_code == 401


@pytest.mark.parametrize(
    "foto",
    [
        "https://example.com/foto.jpg",
        "javascript:alert(1)",
        "data:image/svg+xml;base64,AAAA",
        "data:text/html;base64,AAAA",
        "data:image/jpeg;base64," + "A" * 1_500_001,
        "",
    ],
    ids=["link", "javascript", "svg", "html", "grande", "vazia"],
)
def test_recusa_o_que_nao_e_imagem_enviada_pelo_tutor(client, foto):
    ana = cadastrar(client, "ana@example.com")
    assert client.post(ROTA, headers=ana, json={"foto": foto}).status_code == 422


def test_album_nao_entra_nos_dados_do_usuario_e_some_com_a_conta(client, db_session):
    ana = cadastrar(client, "ana@example.com")
    client.post(ROTA, headers=ana, json={"foto": FOTO})

    assert "fotos" not in client.get("/api/v1/auth/me", headers=ana).json()

    db_session.delete(db_session.query(User).filter(User.email == "ana@example.com").one())
    db_session.commit()
    assert db_session.query(UserPhoto).count() == 0
