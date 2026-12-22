from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import backref, relationship

from app.core.database import Base
from app.models.clinic import Clinic


class ClinicaConferencia(Base):
    """Conferência do cadastro da clínica por uma pessoa.

    Tabela à parte: nenhuma coluna de `clinics` muda. Clínica sem linha aqui é anterior
    à conferência e segue aprovada. "dispensada" = cadastrada com a conferência desligada.
    """

    __tablename__ = "clinica_conferencias"

    clinic_id = Column(Integer, ForeignKey("clinics.id", ondelete="CASCADE"), primary_key=True)
    situacao = Column(String(20), nullable=False)  # aguardando, aprovada, recusada, dispensada
    versao = Column(Integer, nullable=False, default=1)  # sobe a cada reenvio
    enviado_em = Column(DateTime(timezone=True), nullable=False)
    decidido_em = Column(DateTime(timezone=True), nullable=True)
    motivo = Column(String(500), nullable=True)
    crmv_conferido_em = Column(DateTime(timezone=True), nullable=True)  # aprovou digitando o CRMV visto

    responsavel_nome = Column(String(150), nullable=True)
    cidade = Column(String(100), nullable=True)
    uf = Column(String(2), nullable=True)
    sem_cnpj = Column(Boolean, nullable=True)

    sinal_cnpj = Column(Text, nullable=True)  # JSON; só ajuda quem confere, não decide nada
    consultado_em = Column(DateTime(timezone=True), nullable=True)
    mudou_depois_em = Column(DateTime(timezone=True), nullable=True)  # CNPJ/CRMV trocado após aprovada

    clinic = relationship(
        Clinic,
        backref=backref("conferencia", uselist=False, cascade="all, delete-orphan", lazy="selectin"),
    )
