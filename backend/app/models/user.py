import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class User(Base):
    """
    Modelo de Usuário / Tutor do sistema LivePet.
    """
    __tablename__ = "users"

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

    @property
    def tem_senha(self) -> bool:
        """False para conta criada só pelo Google (não há senha do LivePet para trocar)."""
        return bool(self.senha_hash) and self.senha_hash != "!conta-criada-pelo-google"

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

    # Álbum de fotos do tutor. Só é lido quando pedido (não entra no /me).
    fotos = relationship(
        "UserPhoto",
        back_populates="tutor",
        cascade="all, delete-orphan",
        order_by="UserPhoto.id",
    )

    def __repr__(self) -> str:
        return f"<User id={self.id} email='{self.email}'>"
