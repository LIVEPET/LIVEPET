"""Entrada com Google, com o Google simulado e banco SQLite descartável em memória."""
import logging
import os
import sys
from datetime import date, datetime, timedelta, timezone

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import app.main as main_module
from app.api.deps import get_db
from app.core.config import settings
from app.core.database import Base
from app.core.google_auth import SENHA_SEM_USO, banco_pronto_para_google
from app.core.security import get_password_hash
from app.main import app
from app.models.user import User

CLIENT_ID = "cliente-de-teste.apps.googleusercontent.com"
ACEITES = {"aceite_termos": True, "aceite_privacidade": True}


def _token(nome: str) -> str:
    return f"token-simulado-do-google-{nome}"


def _dados_google(**mudancas) -> dict:
    dados = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "1000000000000000000001",
        "email": "Tutor.Google@Example.com",
        "email_verified": True,
        "name": "Tutor do Google",
        "picture": "https://example.com/foto-do-google.png",
    }
    dados.update(mudancas)
    return dados


def _nascimento(anos: int, dias_a_menos: int = 0) -> str:
    hoje = datetime.now(timezone(timedelta(hours=-3))).date()
    try:
        aniversario = hoje.replace(year=hoje.year - anos)
    except ValueError:  # 29 de fevereiro
        aniversario = hoje.replace(year=hoje.year - anos, day=28)
    return (aniversario + timedelta(days=dias_a_menos)).isoformat()


def _engine_em_memoria():
    return create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )


@pytest.fixture()
def banco():
    engine = _engine_em_memoria()
    Base.metadata.create_all(bind=engine)
    Sessao = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = Sessao()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield Sessao
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


@pytest.fixture()
def google(monkeypatch):
    """Liga a entrada com Google e troca a conferência do Google por uma simulada."""
    from google.oauth2 import id_token

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", CLIENT_ID)
    tokens = {}
    chamadas = []

    def falso_verify(credential, request, audience=None, clock_skew_in_seconds=0):
        chamadas.append(audience)
        assert audience == CLIENT_ID
        resposta = tokens.get(credential)
        if resposta is None:
            raise ValueError("token desconhecido")
        if isinstance(resposta, Exception):
            raise resposta
        return resposta

    monkeypatch.setattr(id_token, "verify_oauth2_token", falso_verify)
    tokens["chamadas"] = chamadas
    return tokens


@pytest.fixture()
def client(banco):
    return TestClient(app)


def _usuarios(banco):
    with banco() as db:
        return db.query(User).all()


def _tirar_google_sub(engine):
    with engine.begin() as conn:
        conn.execute(text("DROP INDEX IF EXISTS ux_users_google_sub"))
        conn.execute(text("ALTER TABLE users DROP COLUMN google_sub"))


def _criar_tutor(banco, email="tutor.google@example.com", senha="senhaLivePet1", google_sub=None):
    with banco() as db:
        user = User(nome="Tutor Antigo", email=email, senha_hash=get_password_hash(senha), google_sub=google_sub)
        db.add(user)
        db.commit()
        return user.id


def _entrar(client, nome_token, **extra):
    return client.post("/api/v1/auth/google", json={"credential": _token(nome_token), **extra})


# --- 7. Sem Client ID a rota fica desligada -------------------------------------------------

def test_sem_client_id_a_rota_nao_existe(client, banco, monkeypatch):
    from google.oauth2 import id_token

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")

    def nao_pode_chamar(*args, **kwargs):
        raise AssertionError("não deveria falar com o Google")

    monkeypatch.setattr(id_token, "verify_oauth2_token", nao_pode_chamar)

    resp = _entrar(client, "qualquer", data_nascimento=_nascimento(30), **ACEITES)
    assert resp.status_code == 404
    assert _usuarios(banco) == []


# --- 1. Token inválido, vencido ou de outro site ---------------------------------------------

@pytest.mark.parametrize(
    "resposta",
    [
        None,  # token que o Google não reconhece
        ValueError("Token expired"),
        ValueError("Token has wrong audience"),
        _dados_google(aud="outro-site.apps.googleusercontent.com"),
        _dados_google(aud=[CLIENT_ID, "outro-site.apps.googleusercontent.com"]),
        _dados_google(iss="https://accounts.exemplo.com"),
        _dados_google(sub=""),
        _dados_google(sub="9" * 65),
        _dados_google(email=None),
        _dados_google(email="sem-arroba"),
    ],
)
def test_token_invalido_e_recusado(client, banco, google, resposta, caplog):
    if resposta is not None:
        google[_token("ruim")] = resposta

    with caplog.at_level(logging.DEBUG):
        resp = _entrar(client, "ruim", data_nascimento=_nascimento(30), **ACEITES)

    assert resp.status_code == 401
    assert set(resp.json()) == {"detail"}
    assert _usuarios(banco) == []
    assert _token("ruim") not in caplog.text


def test_google_fora_do_ar_nao_cria_nada(client, banco, google):
    from google.auth import exceptions

    google[_token("rede")] = exceptions.TransportError("sem rede")

    resp = _entrar(client, "rede", data_nascimento=_nascimento(30), **ACEITES)

    assert resp.status_code == 503
    assert _usuarios(banco) == []


# --- 2. E-mail não confirmado no Google --------------------------------------------------------

@pytest.mark.parametrize("valor", [False, None, "true", "false"])
def test_email_nao_verificado_e_recusado(client, banco, google, valor):
    google[_token("sem-verificar")] = _dados_google(email_verified=valor)

    resp = _entrar(client, "sem-verificar", data_nascimento=_nascimento(30), **ACEITES)

    assert resp.status_code == 401
    assert _usuarios(banco) == []


# --- 3. Conta nova só com idade mínima e os dois aceites -------------------------------------

def test_conta_nova_sem_dados_pede_cadastro_e_nao_grava(client, banco, google):
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo")

    assert resp.status_code == 200
    assert resp.json() == {
        "status": "cadastro",
        "email": "tutor.google@example.com",
        "nome": "Tutor do Google",
        "access_token": None,
        "token_type": None,
        "user": None,
    }
    assert _usuarios(banco) == []


@pytest.mark.parametrize(
    "extra",
    [
        {"data_nascimento": _nascimento(30)},
        {"data_nascimento": _nascimento(30), "aceite_termos": True},
        {"data_nascimento": _nascimento(30), "aceite_privacidade": True},
        ACEITES,
    ],
)
def test_conta_nova_sem_aceite_ou_sem_idade_nao_grava(client, banco, google, extra):
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo", **extra)

    assert resp.status_code == 200
    assert resp.json()["status"] == "cadastro"
    assert _usuarios(banco) == []


@pytest.mark.parametrize(
    "nascimento",
    [
        _nascimento(17),
        _nascimento(18, dias_a_menos=1),  # faz 18 amanhã
        _nascimento(0),
    ],
)
def test_conta_nova_com_menos_de_18_anos_nao_grava(client, banco, google, nascimento):
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo", data_nascimento=nascimento, **ACEITES)

    assert resp.status_code == 400
    assert "18 anos" in resp.json()["detail"]
    assert _usuarios(banco) == []


@pytest.mark.parametrize("nascimento", [(date.today() + timedelta(days=400)).isoformat(), "1800-01-01"])
def test_conta_nova_com_data_impossivel_nao_grava(client, banco, google, nascimento):
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo", data_nascimento=nascimento, **ACEITES)

    assert resp.status_code == 400
    assert _usuarios(banco) == []


@pytest.mark.parametrize("nome, esperado", [("", "sem.nome"), ("  ", "sem.nome"), ("A", "sem.nome"), ("N" * 300, "N" * 150)])
def test_conta_nova_recebe_um_nome_valido(client, banco, google, nome, esperado):
    google[_token("novo")] = _dados_google(name=nome, email="sem.nome@example.com")

    resp = _entrar(client, "novo", data_nascimento=_nascimento(30), **ACEITES)

    assert resp.status_code == 200
    assert resp.json()["user"]["nome"] == esperado


def test_conta_nova_completa_e_criada_sem_senha_e_sem_foto(client, banco, google):
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo", data_nascimento=_nascimento(18), **ACEITES)

    assert resp.status_code == 200
    corpo = resp.json()
    assert corpo["status"] == "ok"
    assert corpo["token_type"] == "bearer"
    assert corpo["user"]["email"] == "tutor.google@example.com"
    assert corpo["user"]["nome"] == "Tutor do Google"
    assert corpo["user"]["tem_senha"] is False
    assert corpo["user"]["foto_url"] is None
    assert "google_sub" not in corpo["user"]

    [user] = _usuarios(banco)
    assert user.google_sub == "1000000000000000000001"
    assert user.senha_hash == SENHA_SEM_USO

    eu = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {corpo['access_token']}"})
    assert eu.status_code == 200
    assert eu.json()["tem_senha"] is False


# --- 4. E-mail que já tem conta só é ligado com a senha certa --------------------------------

def test_email_existente_nao_e_ligado_sem_a_senha_certa(client, banco, google):
    _criar_tutor(banco)
    google[_token("dono")] = _dados_google()

    sem_senha = _entrar(client, "dono", data_nascimento=_nascimento(30), **ACEITES)
    assert sem_senha.status_code == 200
    assert sem_senha.json() == {
        "status": "ligar",
        "email": "tutor.google@example.com",
        "nome": None,
        "access_token": None,
        "token_type": None,
        "user": None,
    }

    senha_errada = _entrar(client, "dono", senha="senhaErrada9")
    assert senha_errada.status_code == 401
    assert set(senha_errada.json()) == {"detail"}

    [user] = _usuarios(banco)
    assert user.google_sub is None


def test_email_existente_e_ligado_com_a_senha_certa(client, banco, google):
    user_id = _criar_tutor(banco)
    google[_token("dono")] = _dados_google()

    resp = _entrar(client, "dono", senha="senhaLivePet1")

    assert resp.status_code == 200
    corpo = resp.json()
    assert corpo["status"] == "ok"
    assert corpo["user"]["id"] == user_id
    assert corpo["user"]["tem_senha"] is True
    [user] = _usuarios(banco)
    assert user.google_sub == "1000000000000000000001"

    # Depois de ligada, entra sem pedir a senha de novo e a senha antiga continua valendo.
    de_novo = _entrar(client, "dono")
    assert de_novo.json()["status"] == "ok"
    por_senha = client.post(
        "/api/v1/auth/login", json={"email": "tutor.google@example.com", "senha": "senhaLivePet1"}
    )
    assert por_senha.status_code == 200


def test_tentativas_de_senha_para_ligar_conta_sao_limitadas(client, banco, google):
    _criar_tutor(banco)
    google[_token("dono")] = _dados_google()

    respostas = [_entrar(client, "dono", senha=f"senhaErrada{i}").status_code for i in range(11)]

    assert respostas[:10] == [401] * 10
    assert respostas[10] == 429
    assert _entrar(client, "dono", senha="senhaLivePet1").status_code == 429


def test_conta_ja_ligada_a_outro_google_e_recusada(client, banco, google):
    _criar_tutor(banco, google_sub="9999999999999999999999")
    google[_token("outro")] = _dados_google()

    resp = _entrar(client, "outro", senha="senhaLivePet1")

    assert resp.status_code == 409
    assert "suporte" in resp.json()["detail"]
    [user] = _usuarios(banco)
    assert user.google_sub == "9999999999999999999999"


# --- 5. O que identifica a conta é o sub, não o e-mail ---------------------------------------

def test_mesmo_sub_entra_mesmo_com_outro_email(client, banco, google):
    user_id = _criar_tutor(banco, email="antigo@example.com", google_sub="1000000000000000000001")
    google[_token("mudou")] = _dados_google(email="novo.endereco@example.com")

    resp = _entrar(client, "mudou")

    assert resp.status_code == 200
    corpo = resp.json()
    assert corpo["status"] == "ok"
    assert corpo["user"]["id"] == user_id
    assert corpo["user"]["email"] == "antigo@example.com"
    assert len(_usuarios(banco)) == 1


# --- 6. Conta criada pelo Google não entra por senha -----------------------------------------

@pytest.mark.parametrize("senha", [SENHA_SEM_USO, "qualquerSenha1", " "])
def test_conta_so_google_nao_entra_por_senha(client, banco, google, senha):
    google[_token("novo")] = _dados_google()
    criado = _entrar(client, "novo", data_nascimento=_nascimento(40), **ACEITES).json()

    resp = client.post("/api/v1/auth/login", json={"email": "tutor.google@example.com", "senha": senha})
    assert resp.status_code == 401

    troca = client.put(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {criado['access_token']}"},
        json={"senha": "novaSenha123", "senha_atual": senha},
    )
    assert troca.status_code == 400
    [user] = _usuarios(banco)
    assert user.senha_hash == SENHA_SEM_USO


# --- Limites e banco -------------------------------------------------------------------------

def test_entrada_com_google_tem_o_mesmo_limite_do_login(client, banco, google):
    respostas = [_entrar(client, "desconhecido").status_code for _ in range(16)]

    assert respostas[:15] == [401] * 15
    assert respostas[15] == 429


def test_banco_nao_aceita_o_mesmo_google_em_duas_contas(banco):
    _criar_tutor(banco, email="a@example.com", google_sub="1000000000000000000001")

    with pytest.raises(IntegrityError):
        _criar_tutor(banco, email="b@example.com", google_sub="1000000000000000000001")

    # Contas sem Google (valor vazio) continuam podendo ser várias.
    _criar_tutor(banco, email="c@example.com")
    _criar_tutor(banco, email="d@example.com")


def _banco_antigo(caminho):
    """Banco como o de hoje: tabela users com dados e sem a coluna google_sub."""
    engine = create_engine(f"sqlite:///{caminho}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    _tirar_google_sub(engine)
    with engine.begin() as conn:
        conn.execute(
            text("INSERT INTO users (nome, email, senha_hash) VALUES (:n, :e, :s)"),
            {"n": "Tutor Antigo", "e": "antigo@example.com", "s": get_password_hash("senhaLivePet1")},
        )
    assert "google_sub" not in {c["name"] for c in inspect(engine).get_columns("users")}
    return engine


def _usar_banco(engine):
    Sessao = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = Sessao()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db


def test_sem_o_indice_unico_o_google_fica_fora_e_o_login_continua(banco, google):
    with banco() as db:
        db.execute(text("DROP INDEX ux_users_google_sub"))
        db.commit()
    _criar_tutor(banco, email="antigo@example.com")
    client = TestClient(app)
    google[_token("novo")] = _dados_google()

    resp = _entrar(client, "novo", data_nascimento=_nascimento(30), **ACEITES)

    assert resp.status_code == 503
    assert google["chamadas"] == []
    assert len(_usuarios(banco)) == 1
    login = client.post("/api/v1/auth/login", json={"email": "antigo@example.com", "senha": "senhaLivePet1"})
    assert login.status_code == 200


def test_servidor_nao_sobe_se_a_coluna_nao_existir(tmp_path):
    engine = _banco_antigo(tmp_path / "antigo.db")
    try:
        with pytest.raises(RuntimeError, match="google_sub"):
            main_module._preparar_google(engine)
        with engine.connect() as conn:
            assert conn.execute(text("SELECT email FROM users")).all() == [("antigo@example.com",)]
    finally:
        engine.dispose()


def test_inicio_do_servidor_prepara_o_banco_antigo_sem_perder_dados(tmp_path, monkeypatch, google):
    engine = _banco_antigo(tmp_path / "antigo.db")
    monkeypatch.setattr(main_module, "engine", engine)
    _usar_banco(engine)
    try:
        with engine.connect() as conn:
            assert banco_pronto_para_google(conn) is False

        for _ in range(2):  # subir duas vezes não pode dar erro nem duplicar nada
            with TestClient(app) as client:
                with engine.connect() as conn:
                    assert banco_pronto_para_google(conn) is True
                    linhas = conn.execute(text("SELECT email, google_sub FROM users")).all()
                assert linhas == [("antigo@example.com", None)]

                login = client.post(
                    "/api/v1/auth/login", json={"email": "antigo@example.com", "senha": "senhaLivePet1"}
                )
                assert login.status_code == 200

        with TestClient(app) as client:
            google[_token("dono")] = _dados_google(email="antigo@example.com")
            ligado = _entrar(client, "dono", senha="senhaLivePet1")
            assert ligado.status_code == 200
            assert ligado.json()["status"] == "ok"

        # Como voltar: tirar o índice e a coluna devolve o banco ao formato antigo, com os dados.
        _tirar_google_sub(engine)
        with engine.connect() as conn:
            assert conn.execute(text("SELECT email FROM users")).all() == [("antigo@example.com",)]
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
