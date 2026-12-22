import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.core.database import Base
from app.core.security import create_access_token, password_change_limiter
from app.main import app
from app.models.clinic import Clinic

engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


EMAIL = "senha-atual@clinica-teste.com"
SENHA = "senhaClinica123"


class TestClinicaSenhaAtual(unittest.TestCase):
    """Troca de e-mail e de senha da clínica exige a senha atual."""

    def setUp(self):
        Base.metadata.create_all(bind=engine)
        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)
        resp = self.client.post(
            "/api/clinicas/register",
            json={"nome": "Clínica Senha Atual", "email": EMAIL, "senha": SENHA},
        )
        self.assertEqual(resp.status_code, 201)
        self.clinic_id = resp.json()["id"]
        self.headers = self._entrar(SENHA)

    def tearDown(self):
        password_change_limiter.reset(f"clinica-senha:{self.clinic_id}")
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)

    def _entrar(self, senha, email=EMAIL):
        resp = self.client.post("/api/clinicas/login", json={"email": email, "senha": senha})
        self.assertEqual(resp.status_code, 200, resp.text)
        return {"Authorization": f"Bearer {resp.json()['access_token']}"}

    def _perfil(self, json, headers=None):
        return self.client.put("/api/clinicas/perfil", headers=headers or self.headers, json=json)

    # --- e-mail ---

    def test_trocar_email_sem_senha_atual_e_recusado(self):
        resp = self._perfil({"email": "outro@clinica-teste.com"})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("senha atual", resp.json()["detail"])
        me = self.client.get("/api/clinicas/me", headers=self.headers).json()
        self.assertEqual(me["email"], EMAIL)

    def test_trocar_email_com_senha_atual_errada_e_recusado(self):
        resp = self._perfil({"email": "outro@clinica-teste.com", "senha_atual": "errada123456"})
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.json()["detail"], "Senha atual incorreta.")
        me = self.client.get("/api/clinicas/me", headers=self.headers).json()
        self.assertEqual(me["email"], EMAIL)

    def test_trocar_email_com_senha_atual_certa_funciona_e_encerra_a_sessao(self):
        resp = self._perfil({"email": "Novo@Clinica-Teste.com", "senha_atual": SENHA})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json()["email"], "novo@clinica-teste.com")
        # Trocar o e-mail encerra as sessões abertas antes da troca.
        self.assertEqual(self.client.get("/api/clinicas/me", headers=self.headers).status_code, 401)
        self._entrar(SENHA, email="novo@clinica-teste.com")

    def test_mesmo_email_nao_pede_senha_atual(self):
        # O formulário da clínica envia o e-mail junto com os outros campos.
        resp = self._perfil({"email": EMAIL.upper(), "nome": "Clínica Renomeada"})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json()["nome"], "Clínica Renomeada")

    def test_outros_campos_nao_pedem_senha_atual(self):
        resp = self._perfil({"telefone": "(11) 1111-2222", "sobre": "Texto novo"})
        self.assertEqual(resp.status_code, 200, resp.text)

    def test_falha_na_senha_atual_nao_salva_outros_campos(self):
        resp = self._perfil({"email": "outro@clinica-teste.com", "nome": "Nome Novo"})
        self.assertEqual(resp.status_code, 400)
        me = self.client.get("/api/clinicas/me", headers=self.headers).json()
        self.assertEqual(me["nome"], "Clínica Senha Atual")

    # --- senha ---

    def test_trocar_senha_sem_senha_atual_e_recusado(self):
        resp = self._perfil({"senha": "novaSenha456"})
        self.assertEqual(resp.status_code, 400)
        self._entrar(SENHA)

    def test_trocar_senha_com_senha_atual_errada_e_recusado(self):
        resp = self._perfil({"senha": "novaSenha456", "senha_atual": "errada123456"})
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.json()["detail"], "Senha atual incorreta.")
        self._entrar(SENHA)

    def test_trocar_senha_encerra_sessoes_antigas(self):
        outro_aparelho = self._entrar(SENHA)
        resp = self._perfil({"senha": "novaSenha456", "senha_atual": SENHA})
        self.assertEqual(resp.status_code, 200, resp.text)
        for headers in (self.headers, outro_aparelho):
            antigo = self.client.get("/api/clinicas/me", headers=headers)
            self.assertEqual(antigo.status_code, 401)
            self.assertEqual(antigo.json()["detail"], "Sessão encerrada. Entre novamente.")
        novo = self._entrar("novaSenha456")
        self.assertEqual(self.client.get("/api/clinicas/me", headers=novo).status_code, 200)

    def test_tentativas_com_senha_atual_errada_sao_limitadas(self):
        for _ in range(5):
            self.assertEqual(self._perfil({"senha": "novaSenha456", "senha_atual": "errada123456"}).status_code, 400)
        bloqueado = self._perfil({"senha": "novaSenha456", "senha_atual": SENHA})
        self.assertEqual(bloqueado.status_code, 429)
        self._entrar(SENHA)

    def test_resposta_nao_expoe_senha_nem_versao_da_sessao(self):
        resp = self._perfil({"senha": "novaSenha456", "senha_atual": SENHA})
        corpo = resp.json()
        for campo in ("senha", "senha_hash", "senha_atual", "sessao_versao"):
            self.assertNotIn(campo, corpo)

    # --- compatibilidade ---

    def test_token_antigo_sem_versao_continua_valendo(self):
        # Tokens emitidos antes desta mudança não têm "sv"; seguem válidos até a senha mudar.
        token = create_access_token(subject=self.clinic_id, role="clinic")
        headers = {"Authorization": f"Bearer {token}"}
        self.assertEqual(self.client.get("/api/clinicas/me", headers=headers).status_code, 200)

    def test_clinica_antiga_com_versao_nula_continua_entrando(self):
        db = TestingSessionLocal()
        try:
            clinic = db.query(Clinic).filter(Clinic.id == self.clinic_id).first()
            clinic.sessao_versao = None
            db.commit()
        finally:
            db.close()
        headers = self._entrar(SENHA)
        self.assertEqual(self.client.get("/api/clinicas/me", headers=headers).status_code, 200)
        token_antigo = create_access_token(subject=self.clinic_id, role="clinic")
        self.assertEqual(
            self.client.get("/api/clinicas/me", headers={"Authorization": f"Bearer {token_antigo}"}).status_code,
            200,
        )


if __name__ == "__main__":
    unittest.main()
