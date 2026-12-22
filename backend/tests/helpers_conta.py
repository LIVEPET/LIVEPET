"""Apoio dos testes do login com Google e da exclusão de conta. Só dados falsos.

Roda em SQLite (arquivo, uma conexão por pedido) ou, com CLINIC_TEST_DATABASE_URL,
num esquema descartável de PostgreSQL.
"""
import os
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema, DropSchema

from app.core.database import Base
from app.core.security import create_access_token, get_password_hash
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
from datetime import date

SENHA = "senha123"
ROTA = "/api/v1/auth"
ROTA_CLINICA = "/api/clinicas"


def com_postgres() -> bool:
    return bool(os.getenv("CLINIC_TEST_DATABASE_URL"))


def abrir_banco(tmp_path):
    """Devolve (engine, fechar). Banco sem tabelas."""
    url = os.getenv("CLINIC_TEST_DATABASE_URL")
    if url:
        esquema = "test_conta_" + uuid4().hex
        administrador = create_engine(url)
        with administrador.begin() as conexao:
            conexao.execute(CreateSchema(esquema))
        engine = create_engine(url, connect_args={"options": f"-csearch_path={esquema}"})

        def fechar():
            engine.dispose()
            with administrador.begin() as conexao:
                conexao.execute(DropSchema(esquema, cascade=True))
            administrador.dispose()

        return engine, fechar
    engine = create_engine(f"sqlite:///{tmp_path / 'conta.db'}", connect_args={"check_same_thread": False})
    return engine, engine.dispose


def tutor(numero):
    return {"Authorization": "Bearer " + create_access_token(subject=numero)}


def clinica(numero=1):
    return {"Authorization": "Bearer " + create_access_token(subject=numero, role="clinic")}


def semear(engine):
    """Três tutores, quatro pets, uma clínica, e ligações entre eles."""
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add_all([
            Clinic(id=1, nome="Clínica Um", email="um@example.com", senha_hash=get_password_hash(SENHA)),
            User(id=1, nome="Ana Tutora", email="ana@example.com", senha_hash=get_password_hash(SENHA),
                 telefone="62999990001", cidade="Goiânia", bio="Texto da Ana"),
            User(id=2, nome="Bia Tutora", email="bia@example.com", senha_hash=get_password_hash(SENHA),
                 telefone="62999990002"),
            User(id=3, nome="Caio Tutor", email="caio@example.com", senha_hash=get_password_hash(SENHA)),
        ])
        db.flush()
        db.add_all([
            Pet(id=1, user_id=1, nome="Luna", especie="Gato", raca="SRD", peso=5.5, microchip="CHIP-1"),
            Pet(id=2, user_id=1, nome="Thor", especie="Cão", raca="Boxer", peso=20.0),
            Pet(id=3, user_id=2, nome="Mel", especie="Cão", raca="Poodle"),
            Pet(id=4, user_id=3, nome="Rex", especie="Cão", raca="Labrador"),
        ])
        db.flush()
        db.add_all([
            # Conta da Ana
            UserPhoto(user_id=1, foto="data:image/png;base64,AAAA"),
            Testimonial(user_id=1, texto="Depoimento da Ana"),
            MarketplaceListing(user_id=1, pet_id=1, titulo="Anúncio da Ana"),
            Vaccine(pet_id=1, nome="V10", data_aplicacao=date(2026, 1, 10)),
            MedicalRecord(pet_id=1, tipo="Consulta", descricao="Registro da clínica"),
            CareContact(pet_id=1, nome="Dona Rita", funcao="Pet sitter", telefone="62988880000"),
            Lineage(pet_id=1, pai_pet_id=4, pai_nome="Rex"),
            # Dados dos outros tutores que apontam para a Ana
            MarketplaceListing(user_id=2, pet_id=1, titulo="Anúncio da Bia com a Luna"),
            Lineage(pet_id=3, pai_pet_id=2, pai_nome="Thor"),
            LineageRequest(filhote_pet_id=3, ascendente_pet_id=2, tipo_vinculo="pai",
                           solicitante_user_id=2, solicitado_user_id=1, status="pendente"),
            LineageRequest(filhote_pet_id=3, ascendente_pet_id=4, tipo_vinculo="mae",
                           solicitante_user_id=2, solicitado_user_id=3, status="pendente"),
            PetSwipe(pet_origem_id=1, pet_destino_id=3, acao="like"),
            PetSwipe(pet_origem_id=3, pet_destino_id=2, acao="like"),
            PetSwipe(pet_origem_id=3, pet_destino_id=4, acao="like"),
            # Tabelas da clínica
            ClinicAppointment(id=1, clinic_id=1, pet_id=1, pet_name="Luna", species="Gato", tutor="Ana Tutora",
                              phone="62999990001", service="Consulta", date="2026-12-01", time="10:00",
                              status="Concluído", diagnostico="Diagnóstico da clínica", prescricao="Receita da clínica"),
            ClinicAppointment(id=2, clinic_id=1, pet_id=2, pet_name="Thor", species="Cão", tutor="Ana Tutora",
                              phone="62999990001", service="Vacina", date="2026-12-02", time="11:00"),
            ClinicAppointment(id=3, clinic_id=1, pet_id=3, pet_name="Mel", species="Cão", tutor="Bia Tutora",
                              phone="62999990002", service="Consulta", date="2026-12-03", time="12:00"),
            ClinicPetLinkRequest(id=1, clinic_id=1, pet_id=1, status="aprovado"),
            ClinicPetLinkRequest(id=2, clinic_id=1, pet_id=2, status="pendente"),
            ClinicPetLinkRequest(id=3, clinic_id=1, pet_id=1, status="recusado"),
            ClinicPetLinkRequest(id=4, clinic_id=1, pet_id=3, status="aprovado"),
        ])
        db.commit()
    if engine.dialect.name == "postgresql":
        # Os números acima foram escolhidos à mão: a sequência de cada tabela precisa passar deles.
        with engine.begin() as conexao:
            for tabela in Base.metadata.sorted_tables:
                if "id" in tabela.c and tabela.c.id.primary_key:
                    conexao.execute(text(
                        f"SELECT setval(pg_get_serial_sequence('{tabela.name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {tabela.name}), 1))"
                    ))


def contar(engine, modelo, **filtro):
    with Session(engine) as db:
        return db.query(modelo).filter_by(**filtro).count()
