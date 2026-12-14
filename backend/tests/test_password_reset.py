"""Um cadastro por e-mail e "Esqueci minha senha" com código."""
import re
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import email as correio
from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import forgot_password_limiter, verify_password
from app.main import app
from app.models.password_reset import PasswordResetCode
from app.models.user import User

engine = create_engine(
    "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
)
Sessao = sessionmaker(autocommit=False, autoflush=False, bind=engine)

ANA = {"nome": "Ana <b>Lima</b>", "email": "ana@livepet.com", "senha": "antiga123"}
ESQUECI = "/api/v1/auth/forgot-password"
NOVA = "/api/v1/auth/reset-password"


@pytest.fixture
def db():
    Base.metadata.create_all(bind=engine)
    sessao = Sessao()
    yield sessao
    sessao.close()
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client(db):
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.pop(get_db, None)


@pytest.fixture
def enviados(monkeypatch):
    caixa = []
    monkeypatch.setattr(settings, "EMAIL_WEBHOOK_URL", "https://exemplo.invalid/enviar")
    monkeypatch.setattr(settings, "EMAIL_WEBHOOK_TOKEN", "token-de-teste")
    monkeypatch.setattr(correio, "enviar_email", lambda *a: caixa.append(a) or True)
    return caixa


def cadastrar(client, **extra):
    return client.post("/api/v1/auth/register", json={**ANA, **extra})


def codigo_de(mensagem):
    return re.search(r": (\d{6})\n", mensagem[2]).group(1)


def pedir_codigo(client, enviados, email=ANA["email"]):
    assert client.post(ESQUECI, json={"email": email}).status_code == 200
    return codigo_de(enviados[-1])


def redefinir(client, codigo, senha="nova4567", email=ANA["email"]):
    return client.post(NOVA, json={"email": email, "codigo": codigo, "senha": senha})


def entrar(client, senha, email=ANA["email"]):
    return client.post("/api/v1/auth/login", json={"email": email, "senha": senha})


def envelhecer(db, **delta):
    for c in db.query(PasswordResetCode).all():
        c.criado_em = datetime.now(timezone.utc) - timedelta(**delta)
    db.commit()


@pytest.mark.parametrize("email", ["ana@livepet.com", "ANA@LivePet.com", "  ana@livepet.com  "])
def test_so_um_cadastro_por_email(client, db, email):
    assert cadastrar(client).status_code == 201
    resposta = cadastrar(client, nome="Outra Ana", email=email)
    assert resposta.status_code == 400
    assert "Já existe" in resposta.json()["detail"]
    assert db.query(User).count() == 1


def test_codigo_cria_nova_senha(client, db, enviados):
    cadastrar(client)
    codigo = pedir_codigo(client, enviados, "  ANA@livepet.com ")
    assert enviados[-1][0] == ANA["email"]
    # O nome digitado no cadastro não vira HTML no e-mail.
    assert "<b>" not in enviados[-1][3]
    # O código não fica guardado em texto puro.
    assert db.query(PasswordResetCode).one().codigo_hash != codigo

    assert redefinir(client, codigo).status_code == 200
    assert entrar(client, "nova4567").status_code == 200
    assert entrar(client, ANA["senha"]).status_code == 401
    # O mesmo código não serve duas vezes.
    assert redefinir(client, codigo, "outra8901").status_code == 400


def test_email_sem_cadastro_responde_igual_e_nao_envia(client, enviados):
    cadastrar(client)
    com = client.post(ESQUECI, json={"email": ANA["email"]})
    sem = client.post(ESQUECI, json={"email": "ninguem@livepet.com"})
    assert (com.status_code, com.json()) == (sem.status_code, sem.json())
    assert len(enviados) == 1
    assert redefinir(client, "123456", email="ninguem@livepet.com").status_code == 400


def test_codigo_vencido_nao_vale(client, db, enviados):
    cadastrar(client)
    codigo = pedir_codigo(client, enviados)
    db.query(PasswordResetCode).one().expira_em = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    assert redefinir(client, codigo).status_code == 400


def test_cinco_palpites_errados_queimam_o_codigo(client, enviados):
    cadastrar(client)
    codigo = pedir_codigo(client, enviados)
    errado = f"{(int(codigo) + 1) % 1_000_000:06d}"
    for _ in range(5):
        assert redefinir(client, errado).status_code == 400
    assert redefinir(client, codigo).status_code == 400
    assert entrar(client, ANA["senha"]).status_code == 200


def test_so_o_codigo_mais_novo_vale(client, db, enviados):
    cadastrar(client)
    primeiro = pedir_codigo(client, enviados)
    envelhecer(db, minutes=2)
    segundo = pedir_codigo(client, enviados)
    if primeiro != segundo:
        assert redefinir(client, primeiro).status_code == 400
    assert redefinir(client, segundo).status_code == 200


def test_limite_de_envios_por_conta(client, db, enviados):
    cadastrar(client)
    pedir_codigo(client, enviados)
    # Antes de 1 minuto não reenvia.
    client.post(ESQUECI, json={"email": ANA["email"]})
    assert len(enviados) == 1
    # No máximo 5 por hora, mesmo respeitando o intervalo.
    for _ in range(8):
        envelhecer(db, minutes=2)
        forgot_password_limiter.requests.clear()
        client.post(ESQUECI, json={"email": ANA["email"]})
    assert len(enviados) == 5


def test_limite_de_pedidos_por_ip(client, enviados):
    for i in range(5):
        assert client.post(ESQUECI, json={"email": f"x{i}@livepet.com"}).status_code == 200
    assert client.post(ESQUECI, json={"email": "x9@livepet.com"}).status_code == 429


def test_senha_fraca_e_recusada_sem_gastar_o_codigo(client, enviados):
    cadastrar(client)
    codigo = pedir_codigo(client, enviados)
    assert redefinir(client, codigo, "somenteletras").status_code == 422
    assert redefinir(client, codigo).status_code == 200


def test_sem_envio_configurado_avisa(client, monkeypatch):
    monkeypatch.setattr(settings, "EMAIL_WEBHOOK_URL", "")
    assert client.post(ESQUECI, json={"email": ANA["email"]}).status_code == 503


def test_envio_chama_o_script_e_falha_sem_derrubar(monkeypatch):
    import httpx

    chamadas = []

    def falso_post(url, **kwargs):
        chamadas.append((url, kwargs))
        return httpx.Response(200, json={"ok": True}, request=httpx.Request("POST", url))

    monkeypatch.setattr(settings, "EMAIL_WEBHOOK_URL", "https://exemplo.invalid/enviar")
    monkeypatch.setattr(settings, "EMAIL_WEBHOOK_TOKEN", "segredo")
    monkeypatch.setattr(httpx, "post", falso_post)
    assert correio.enviar_email("ana@livepet.com", "Oi", "texto", "<p>texto</p>") is True
    assert chamadas[0][1]["json"]["token"] == "segredo"
    assert chamadas[0][1]["follow_redirects"] is True

    def sem_rede(url, **kwargs):
        raise httpx.ConnectError("fora do ar")

    monkeypatch.setattr(httpx, "post", sem_rede)
    assert correio.enviar_email("ana@livepet.com", "Oi", "texto", "<p>texto</p>") is False
