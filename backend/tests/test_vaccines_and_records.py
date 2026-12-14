import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db
from app.core.database import Base
from app.main import app
from app.models.medical_record import MedicalRecord
from app.models.vaccine import Vaccine

# Configura banco de dados SQLite isolado em memória
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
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


class TestVaccinesAndRecords(unittest.TestCase):
    """
    Testes de integração para Vacinas e Prontuários Médicos (Issue #19).
    """

    def setUp(self):
        Base.metadata.create_all(bind=engine)
        app.dependency_overrides[get_db] = override_get_db
        self.client = TestClient(app)

        # Cadastro e login do Tutor 1
        resp_reg = self.client.post(
            "/auth/register",
            json={
                "nome": "Juliana Paes",
                "email": "juliana@livepet.com",
                "senha": "senhaSegura123",
                "telefone": "11977778888",
            },
        )
        self.assertEqual(resp_reg.status_code, 201)
        resp_login = self.client.post(
            "/auth/login",
            json={"email": "juliana@livepet.com", "senha": "senhaSegura123"},
        )
        self.token1 = resp_login.json()["access_token"]
        self.headers1 = {"Authorization": f"Bearer {self.token1}"}

        # Cria Pet para o Tutor 1
        resp_pet = self.client.post(
            "/pets",
            headers=self.headers1,
            json={"nome": "Pipoca", "especie": "Gato", "raca": "Siamês", "peso": 4.1},
        )
        self.assertEqual(resp_pet.status_code, 201)
        self.pet1_id = resp_pet.json()["id"]

        # Cadastro e login do Tutor 2
        self.client.post(
            "/auth/register",
            json={
                "nome": "Marcos Silva",
                "email": "marcos@livepet.com",
                "senha": "senhaSegura456",
            },
        )
        resp_login2 = self.client.post(
            "/auth/login",
            json={"email": "marcos@livepet.com", "senha": "senhaSegura456"},
        )
        self.token2 = resp_login2.json()["access_token"]
        self.headers2 = {"Authorization": f"Bearer {self.token2}"}

    def tearDown(self):
        app.dependency_overrides.pop(get_db, None)
        Base.metadata.drop_all(bind=engine)

    def _semear_como_clinica(self):
        """Grava direto no banco, como faz a conclusão de um atendimento da clínica."""
        db = TestingSessionLocal()
        try:
            vacina = Vaccine(pet_id=self.pet1_id, nome="V5 Felina", data_aplicacao=date(2026, 3, 1))
            registro = MedicalRecord(
                pet_id=self.pet1_id,
                tipo="Consulta de Rotina",
                descricao="Pet em ótimo estado geral.",
                peso_registrado=4.25,
            )
            db.add_all([vacina, registro])
            db.commit()
            return vacina.id, registro.id
        finally:
            db.close()

    def test_tutor_nao_registra_dado_veterinario(self):
        tentativas = [
            ("vaccines", {"nome": "V5 Felina", "data_aplicacao": "2026-03-01"}),
            ("medical-records", {"tipo": "Alergia", "descricao": "Digitado pelo tutor"}),
        ]
        for caminho, corpo in tentativas:
            resp = self.client.post(f"/pets/{self.pet1_id}/{caminho}", headers=self.headers1, json=corpo)
            self.assertEqual(resp.status_code, 403, caminho)
            self.assertIn("veterinário", resp.json()["detail"])
            lista = self.client.get(f"/pets/{self.pet1_id}/{caminho}", headers=self.headers1)
            self.assertEqual(lista.json(), [], caminho)

    def test_tutor_nao_apaga_registro_da_clinica(self):
        vacina_id, registro_id = self._semear_como_clinica()
        for caminho, item_id in (("vaccines", vacina_id), ("medical-records", registro_id)):
            resp = self.client.delete(f"/pets/{self.pet1_id}/{caminho}/{item_id}", headers=self.headers1)
            self.assertEqual(resp.status_code, 403, caminho)
            lista = self.client.get(f"/pets/{self.pet1_id}/{caminho}", headers=self.headers1)
            self.assertEqual([item["id"] for item in lista.json()], [item_id], caminho)

    def test_tutor_consulta_o_que_a_clinica_registrou(self):
        self._semear_como_clinica()
        detalhes = self.client.get(f"/pets/{self.pet1_id}", headers=self.headers1)
        self.assertEqual(detalhes.status_code, 200)
        self.assertEqual(detalhes.json()["vaccines"][0]["nome"], "V5 Felina")
        self.assertEqual(detalhes.json()["medical_records"][0]["tipo"], "Consulta de Rotina")

    def test_outro_tutor_nao_le_e_visitante_nao_grava(self):
        self._semear_como_clinica()
        for caminho in ("vaccines", "medical-records"):
            alheio = self.client.get(f"/pets/{self.pet1_id}/{caminho}", headers=self.headers2)
            self.assertEqual(alheio.status_code, 403, caminho)
            anonimo = self.client.post(f"/pets/{self.pet1_id}/{caminho}", json={})
            self.assertEqual(anonimo.status_code, 401, caminho)


if __name__ == "__main__":
    unittest.main()
