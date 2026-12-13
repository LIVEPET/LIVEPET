import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Index, Integer, String, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class User(Base):
    """
    Modelo de Usuário / Tutor do sistema LivePet.
    """
    __tablename__ = "users"
    __table_args__ = (Index("ux_users_google_sub", "google_sub", unique=True),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    nome = Column(String(150), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    senha_hash = Column(String(255), nullable=False)
    telefone = Column(String(20), nullable=True)
    foto_url = Column(String, nullable=True)
    cidade = Column(String(100), nullable=True)
    estado = Column(String(50), nullable=True)
    nome_canil = Column(String(150), nullable=True)
    bio = Column(String, nullable=True)
    criado_em = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    # Identificador da conta Google ligada a este tutor (vazio para quem entra só com senha).
    google_sub = Column(String(64), nullable=True)

    # Relacionamento 1:N com Pets
    pets = relationship(
        "Pet",
        back_populates="tutor",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    # Relacionamento 1:N com Anúncios no Marketplace
    marketplace_listings = relationship(
        "MarketplaceListing",
        back_populates="tutor",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    @property
    def tem_senha(self) -> bool:
        """Falso para contas criadas pelo Google, que não têm senha do LivePet."""
        return bool(self.senha_hash) and self.senha_hash.startswith("$2")

    def __repr__(self) -> str:
        return f"<User id={self.id} email='{self.email}'>"
