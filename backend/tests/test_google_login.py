"""Login com Google (POST /api/v1/auth/google). Só dados falsos e chaves geradas no teste.

Os tokens são assinados de verdade (RSA) por uma chave criada aqui; a "Google" dos testes é um
transporte falso que entrega o certificado público dessa chave. Nada sai para a internet.
Roda em SQLite ou, com CLINIC_TEST_DATABASE_URL, num esquema descartável de PostgreSQL.
"""
import base64
import datetime
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from fastapi.testclient import TestClient
from google.auth import crypt as google_crypt
from google.auth import exceptions as google_exceptions
from google.auth import jwt as google_jwt
from sqlalchemy.orm import Session

from app.core import google_login
from app.core.config import settings
from app.core.database import get_db
from app.core.security import verify_password
from app.main import app
from app.models.pet import Pet
from app.models.user import User
from tests.helpers_conta import ROTA, SENHA, abrir_banco, com_postgres, contar, semear

CLIENT_ID = "123456789-teste.apps.googleusercontent.com"
KID = "chave-de-teste-1"
ROTA_GOOGLE = f"{ROTA}/google"
EMISSOR = "https://accounts.google.com"


def _chave_e_certificado():
    chave = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    nome = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "google-de-mentira")])
    agora = datetime.datetime.now(datetime.timezone.utc)
    certificado = (
        x509.CertificateBuilder()
        .subject_name(nome)
        .issuer_name(nome)
        .public_key(chave.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(agora - datetime.timedelta(days=1))
        .not_valid_after(agora + datetime.timedelta(days=30))
        .sign(chave, hashes.SHA256())
    )
    pem_chave = chave.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    return pem_chave, certificado.public_bytes(serialization.Encoding.PEM).decode()


PEM_GOOGLE, CERT_GOOGLE = _chave_e_certificado()
PEM_OUTRO, _ = _chave_e_certificado()  # chave de quem não é o Google


class RespostaFalsa:
    def __init__(self, status=200, corpo=None):
        self.status = status
        self.data = json.dumps(corpo if corpo is not None else {}).encode()
        self.headers = {}


class GoogleFalso:
    """Transporte no lugar do HTTP: entrega os certificados do 'Google' dos testes."""

    def __init__(self):
        self.chamadas = []
        self.status = 200
        self.erro = None
        self.certificados = {KID: CERT_GOOGLE}

    def __call__(self, url, method="GET", body=None, headers=None, timeout=None, **kwargs):
        self.chamadas.append(url)
        if self.erro:
            raise self.erro
        return RespostaFalsa(self.status, self.certificados)


def assinar(pem=PEM_GOOGLE, kid=KID, **mudancas):
    agora = int(time.time())
    carga = {
        "iss": EMISSOR,
        "aud": CLIENT_ID,
        "sub": "1100000000000000001",
        "email": "novo.tutor@example.com",
        "email_verified": True,
        "name": "Novo Tutor",
        "iat": agora,
        "exp": agora + 3600,
    }
    carga.update(mudancas)
    for chave in [c for c, v in carga.items() if v is None]:
        del carga[chave]  # None = tirar a informação do token
    assinador = google_crypt.RSASigner.from_string(pem, kid)
    return google_jwt.encode(assinador, carga).decode()


def _b64(dados: bytes) -> str:
    return base64.urlsafe_b64encode(dados).rstrip(b"=").decode()


def forjado(alg, carga=None, segredo=b""):
    """Token com cabeçalho trocado (alg none ou HS256), como um atacante montaria."""
    agora = int(time.time())
    carga = carga or {"iss": EMISSOR, "aud": CLIENT_ID, "sub": "1", "email": "ana@example.com",
                      "email_verified": True, "exp": agora + 3600}
    cabecalho = _b64(json.dumps({"alg": alg, "typ": "JWT", "kid": KID}).encode())
    corpo = _b64(json.dumps(carga).encode())
    assinatura = ""
    if alg == "HS256":
        import hashlib
        import hmac

        assinatura = _b64(hmac.new(segredo, f"{cabecalho}.{corpo}".encode(), hashlib.sha256).digest())
    return f"{cabecalho}.{corpo}.{assinatura}"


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
def google(monkeypatch):
    falso = GoogleFalso()
    google_login.limpar_copia_das_chaves()
    monkeypatch.setattr(google_login, "_transporte", falso)
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", CLIENT_ID)
    yield falso
    google_login.limpar_copia_das_chaves()


@pytest.fixture
def client(banco):
    with TestClient(app) as cliente:
        yield cliente


def entrar(client, credential, **extra):
    return client.post(ROTA_GOOGLE, json={"credential": credential, **extra})


def usuarios(engine):
    with Session(engine) as db:
        return sorted(u.email for u in db.query(User).all())


# --- sem ID de cliente --------------------------------------------------------------------------


def test_sem_client_id_responde_503_e_nada_muda(client, banco, monkeypatch):
    falso = GoogleFalso()
    monkeypatch.setattr(google_login, "_transporte", falso)
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
    antes = usuarios(banco)
    r = entrar(client, assinar(), aceita_termos=True)
    assert r.status_code == 503
    assert "não está ligado" in r.json()["detail"]
    assert falso.chamadas == []  # nem pergunta ao Google
    assert usuarios(banco) == antes
    # O resto do app segue normal.
    r = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA})
    assert r.status_code == 200


def test_o_exemplo_de_variaveis_traz_o_client_id_vazio():
    exemplo = (Path(__file__).resolve().parents[1] / ".env.example").read_text(encoding="utf-8")
    linhas = [l.strip() for l in exemplo.splitlines() if l.strip().startswith("GOOGLE_CLIENT_ID")]
    assert linhas == ["GOOGLE_CLIENT_ID="]


# --- token válido ------------------------------------------------------------------------------


def test_conta_nova_com_aceite_cria_a_conta_e_responde_como_o_login(client, banco, google):
    r = entrar(client, assinar(email="Novo.Tutor@Example.com"), aceita_termos=True, versao_termos="1.0")
    assert r.status_code == 200, r.text
    corpo = r.json()
    assert corpo["token_type"] == "bearer" and corpo["access_token"]
    assert corpo["user"]["email"] == "novo.tutor@example.com"
    assert corpo["user"]["nome"] == "Novo Tutor"
    assert "senha_hash" not in json.dumps(corpo)
    assert "novo.tutor@example.com" in usuarios(banco)
    # Mesmo formato do /login: as mesmas chaves.
    login = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA}).json()
    assert set(corpo) == set(login)
    assert set(corpo["user"]) == set(login["user"])
    # O token serve para o resto do app.
    eu = client.get(f"{ROTA}/me", headers={"Authorization": f"Bearer {corpo['access_token']}"})
    assert eu.status_code == 200 and eu.json()["email"] == "novo.tutor@example.com"


def test_a_conta_criada_pelo_google_nao_tem_senha_que_entre(client, banco, google):
    corpo = entrar(client, assinar(), aceita_termos=True).json()
    assert corpo["user"]["tem_senha"] is False
    cabecalho = {"Authorization": f"Bearer {corpo['access_token']}"}
    assert client.get(f"{ROTA}/me", headers=cabecalho).json()["tem_senha"] is False
    with Session(banco) as db:
        conta = db.query(User).filter_by(email="novo.tutor@example.com").one()
        assert conta.senha_hash == google_login.SENHA_INDISPONIVEL  # marcador, nunca uma senha escolhida
        assert not verify_password("", conta.senha_hash)
        assert not verify_password(google_login.SENHA_INDISPONIVEL, conta.senha_hash)
    for tentativa in ("x", "senha123", "google", "novo.tutor@example.com", google_login.SENHA_INDISPONIVEL):
        r = client.post(f"{ROTA}/login", json={"email": "novo.tutor@example.com", "senha": tentativa})
        assert r.status_code == 401, r.text
    # Trocar a senha também não abre porta: exige a senha atual, que não existe.
    r = client.put(f"{ROTA}/me", headers=cabecalho, json={"senha": "nova12345", "senha_atual": google_login.SENHA_INDISPONIVEL})
    assert r.status_code in (400, 401, 403, 422), r.text
    with Session(banco) as db:
        assert db.query(User).filter_by(email="novo.tutor@example.com").one().senha_hash == google_login.SENHA_INDISPONIVEL
    # Quem tem senha segue marcado como tendo.
    ana = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA}).json()
    assert ana["user"]["tem_senha"] is True


def test_conta_nova_sem_aceite_dos_termos_nao_e_criada(client, banco, google):
    antes = usuarios(banco)
    for extra in ({}, {"aceita_termos": False}, {"aceita_termos": None}, {"aceita_termos": "true"}, {"aceita_termos": 1}):
        r = entrar(client, assinar(), **extra)
        assert r.status_code == 422, (extra, r.text)
        if isinstance(r.json()["detail"], str):  # ausente, falso ou nulo: o código que a tela espera
            assert r.json()["codigo"] == "aceite_termos_obrigatorio"
            assert "Termos" in r.json()["detail"]
    assert usuarios(banco) == antes


def test_e_mail_que_ja_tem_conta_com_senha_e_recusado_sem_ligar_contas(client, banco, google):
    for extra in ({}, {"aceita_termos": True}):
        r = entrar(client, assinar(email="ANA@example.com", name="Outro Nome Do Google"), **extra)
        assert r.status_code == 409, r.text
        assert r.json() == {
            "detail": "Este e-mail já tem conta com senha. Entre com e-mail e senha.",
            "codigo": "conta_com_senha",
        }
        assert "access_token" not in r.text
    assert contar(banco, User) == 3  # ninguém novo
    with Session(banco) as db:
        ana = db.get(User, 1)
        assert ana.google_sub is None  # nada foi ligado à conta
        assert ana.nome == "Ana Tutora" and ana.telefone == "62999990001"
        assert db.query(Pet).filter(Pet.user_id == 1).count() == 2
    # A senha antiga continua valendo, como antes.
    assert client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA}).status_code == 200


def test_e_mail_de_conta_criada_por_outro_google_tambem_e_recusado(client, banco, google):
    assert entrar(client, assinar(sub="sub-do-primeiro"), aceita_termos=True).status_code == 200
    r = entrar(client, assinar(sub="sub-de-outro-google"), aceita_termos=True)
    assert r.status_code == 409
    assert r.json()["codigo"] == "email_em_uso"
    assert usuarios(banco).count("novo.tutor@example.com") == 1


def test_a_conta_google_e_achada_pelo_sub_mesmo_com_outro_email_no_token(client, banco, google):
    primeiro = entrar(client, assinar(), aceita_termos=True).json()
    segundo = entrar(client, assinar(email="outro.email@example.com"))
    assert segundo.status_code == 200, segundo.text
    assert segundo.json()["user"]["id"] == primeiro["user"]["id"]
    assert "outro.email@example.com" not in usuarios(banco)
    with Session(banco) as db:
        assert db.query(User).filter_by(google_sub="1100000000000000001").count() == 1


def test_o_sub_fica_guardado_e_e_unico(client, banco, google):
    from sqlalchemy.exc import IntegrityError

    entrar(client, assinar(), aceita_termos=True)
    with Session(banco) as db:
        db.add(User(nome="Copia", email="copia@example.com", senha_hash="x", google_sub="1100000000000000001"))
        with pytest.raises(IntegrityError):
            db.commit()


def test_o_google_nunca_vira_login_de_conta_antiga_nem_com_aceite_na_mao(client, banco, google):
    # A vítima ainda não usou o Google; alguém já tinha criado a conta com o e-mail dela e uma senha.
    client.post(f"{ROTA}/register", json={"nome": "Intruso", "email": "vitima@example.com", "senha": "intruso123"})
    r = entrar(client, assinar(email="vitima@example.com", sub="sub-da-vitima"), aceita_termos=True)
    assert r.status_code == 409 and r.json()["codigo"] == "conta_com_senha"
    with Session(banco) as db:
        assert db.query(User).filter_by(google_sub="sub-da-vitima").count() == 0


def test_sem_nome_no_token_a_conta_se_chama_tutor(client, banco, google):
    r = entrar(client, assinar(name=None), aceita_termos=True)
    assert r.status_code == 200
    assert r.json()["user"]["nome"] == "Tutor"


def test_e_mail_verificado_como_texto_true_vale(client, banco, google):
    assert entrar(client, assinar(email_verified="true"), aceita_termos=True).status_code == 200


def test_entrar_de_novo_com_o_mesmo_google_reaproveita_a_conta(client, banco, google):
    primeiro = entrar(client, assinar(), aceita_termos=True).json()
    segundo = entrar(client, assinar()).json()
    assert primeiro["user"]["id"] == segundo["user"]["id"]
    assert contar(banco, User) == 4


# --- token que não vale ------------------------------------------------------------------------


@pytest.mark.parametrize(
    "token",
    [
        pytest.param(lambda: assinar(pem=PEM_OUTRO), id="assinado-por-outra-chave"),
        pytest.param(lambda: assinar(kid="chave-que-nao-existe"), id="chave-desconhecida"),
        pytest.param(lambda: assinar(aud="outro-app.apps.googleusercontent.com"), id="aud-errado"),
        pytest.param(lambda: assinar(aud=None), id="sem-aud"),
        pytest.param(lambda: assinar(iss="https://evil.example.com"), id="iss-errado"),
        pytest.param(lambda: assinar(iss=None), id="sem-iss"),
        pytest.param(lambda: assinar(exp=int(time.time()) - 3600), id="vencido"),
        pytest.param(lambda: assinar(email_verified=False), id="email-nao-verificado"),
        pytest.param(lambda: assinar(email_verified="false"), id="email-nao-verificado-texto"),
        pytest.param(lambda: assinar(email_verified=None), id="sem-email-verified"),
        pytest.param(lambda: assinar(email=None), id="sem-email"),
        pytest.param(lambda: assinar(email="   "), id="email-em-branco"),
        pytest.param(lambda: assinar(sub=None), id="sem-sub"),
        pytest.param(lambda: assinar(email="sem-arroba"), id="email-sem-arroba"),
        pytest.param(lambda: assinar(email="a" * 300 + "@example.com"), id="email-enorme"),
        pytest.param(lambda: assinar(email=["lista@example.com"]), id="email-nao-e-texto"),
        pytest.param(lambda: assinar(sub="s" * 300), id="sub-enorme"),
        pytest.param(lambda: assinar(sub=12345), id="sub-nao-e-texto"),
        pytest.param(lambda: forjado("none"), id="alg-none"),
        pytest.param(lambda: forjado("HS256", segredo=CERT_GOOGLE.encode()), id="hs256-com-o-certificado-como-segredo"),
        pytest.param(lambda: "abc", id="lixo"),
        pytest.param(lambda: "a.b.c", id="tres-partes-de-lixo"),
        pytest.param(lambda: "x" * 3000, id="texto-enorme-sem-pontos"),
    ],
)
def test_token_que_nao_vale_da_401_e_nao_cria_conta(client, banco, google, token):
    antes = usuarios(banco)
    r = entrar(client, token(), aceita_termos=True)
    assert r.status_code == 401, r.text
    assert r.json()["detail"] == "Não foi possível entrar com o Google. Tente de novo."
    assert usuarios(banco) == antes


def test_token_de_conta_existente_com_aud_errado_nao_entra(client, banco, google):
    r = entrar(client, assinar(email="ana@example.com", aud="outro-app"))
    assert r.status_code == 401


def test_token_vencido_ha_poucos_segundos_ainda_passa_na_tolerancia_do_relogio(client, banco, google):
    assert entrar(client, assinar(exp=int(time.time()) - 3), aceita_termos=True).status_code == 200


def test_credential_vazio_ou_grande_demais_e_recusado(client, banco, google):
    assert client.post(ROTA_GOOGLE, json={"credential": ""}).status_code == 422
    assert client.post(ROTA_GOOGLE, json={}).status_code == 422
    assert client.post(ROTA_GOOGLE, json={"credential": "a" * 9000}).status_code == 422
    assert google.chamadas == []


def test_token_de_lixo_nem_chega_a_perguntar_ao_google(client, banco, google):
    assert entrar(client, "abc").status_code == 401
    assert entrar(client, "a.b.c").status_code == 401
    assert entrar(client, forjado("none")).status_code == 401
    assert entrar(client, forjado("HS256", segredo=b"x")).status_code == 401
    assert google.chamadas == []  # cabeçalho que não é RS256 com chave: recusado antes de buscar chaves


def test_as_chaves_do_google_ficam_em_memoria_pelo_tempo_informado(client, banco, google, monkeypatch):
    relogio = {"agora": 1000.0}
    monkeypatch.setattr(google_login, "_agora", lambda: relogio["agora"])
    entrar(client, assinar(), aceita_termos=True)
    entrar(client, assinar())
    entrar(client, assinar(pem=PEM_OUTRO))  # token ruim também usa a cópia
    assert len(google.chamadas) == 1
    relogio["agora"] += 3601  # passou a validade padrão (1 hora)
    entrar(client, assinar())
    assert len(google.chamadas) == 2


def test_se_o_google_oscilar_vale_a_ultima_copia_boa(client, banco, google, monkeypatch):
    relogio = {"agora": 1000.0}
    monkeypatch.setattr(google_login, "_agora", lambda: relogio["agora"])
    assert entrar(client, assinar(), aceita_termos=True).status_code == 200
    relogio["agora"] += 4000  # a cópia venceu
    google.erro = google_exceptions.TransportError("sem rede")
    assert entrar(client, assinar()).status_code == 200  # usa a cópia velha
    relogio["agora"] += 25 * 3600  # velha demais
    assert entrar(client, assinar()).status_code == 503


def test_o_tempo_da_copia_segue_o_cache_control_do_google(client, banco, google, monkeypatch):
    relogio = {"agora": 1000.0}
    monkeypatch.setattr(google_login, "_agora", lambda: relogio["agora"])
    original = google.__call__

    def com_cabecalho(*a, **k):
        resposta = original(*a, **k)
        resposta.headers = {"Cache-Control": "public, max-age=300, must-revalidate"}
        return resposta

    monkeypatch.setattr(google_login, "_transporte", com_cabecalho)
    entrar(client, assinar(), aceita_termos=True)
    relogio["agora"] += 200
    entrar(client, assinar())
    assert len(google.chamadas) == 1
    relogio["agora"] += 200  # 400 s > 300 s
    entrar(client, assinar())
    assert len(google.chamadas) == 2


# --- Google fora do ar -------------------------------------------------------------------------


def test_google_fora_do_ar_da_503_sem_criar_conta(client, banco, google):
    antes = usuarios(banco)
    google.status = 500
    r = entrar(client, assinar(), aceita_termos=True)
    assert r.status_code in (401, 503)
    google.status = 200
    google.erro = google_exceptions.TransportError("sem rede")
    r = entrar(client, assinar(), aceita_termos=True)
    assert r.status_code == 503
    assert "Google" in r.json()["detail"]
    assert usuarios(banco) == antes


def test_depois_que_o_google_volta_a_entrada_funciona(client, banco, google):
    google.erro = google_exceptions.TransportError("sem rede")
    assert entrar(client, assinar(), aceita_termos=True).status_code == 503
    google.erro = None
    assert entrar(client, assinar(), aceita_termos=True).status_code == 200


# --- limites e conta apagada -------------------------------------------------------------------


def test_muitas_tentativas_seguidas_do_mesmo_endereco_levam_429(client, banco, google):
    codigos = [entrar(client, "abc").status_code for _ in range(40)]
    assert 429 in codigos
    assert set(codigos) <= {401, 429}
    # O limite do Google é só dele: o login por senha do mesmo endereço segue livre.
    r = client.post(f"{ROTA}/login", json={"email": "ana@example.com", "senha": SENHA})
    assert r.status_code == 200


def test_conta_criada_pelo_google_pode_ser_excluida_e_o_google_cria_outra_do_zero(client, banco, google):
    token = entrar(client, assinar(), aceita_termos=True).json()["access_token"]
    cabecalho = {"Authorization": f"Bearer {token}"}
    r = client.request("DELETE", f"{ROTA}/me", headers=cabecalho, json={"confirmacao": "EXCLUIR"})
    assert r.status_code == 204
    assert client.get(f"{ROTA}/me", headers=cabecalho).status_code == 401
    assert "novo.tutor@example.com" not in usuarios(banco)
    # Sem conta e sem aceite, o Google não recria; com aceite, nasce uma conta nova e vazia.
    assert entrar(client, assinar()).status_code == 422
    assert entrar(client, assinar(), aceita_termos=True).status_code == 200


@pytest.mark.skipif(not com_postgres(), reason="a disputa pelo mesmo e-mail só vale no PostgreSQL")
def test_duas_primeiras_entradas_ao_mesmo_tempo_geram_uma_conta_so(client, banco, google):
    def uma_entrada(_):
        with TestClient(app) as outro:
            return entrar(outro, assinar(), aceita_termos=True).status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        codigos = list(pool.map(uma_entrada, range(4)))
    assert set(codigos) <= {200, 503}, codigos
    assert 200 in codigos
    assert contar(banco, User, email="novo.tutor@example.com") == 1
