from sqlalchemy import Column, DateTime, ForeignKey, Integer, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class UserPhoto(Base):
    """
    Foto do álbum do tutor. Fica fora da tabela de usuários para o login
    e o /me continuarem leves.
    """
    __tablename__ = "user_photos"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    foto = Column(Text, nullable=False)
    criado_em = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    tutor = relationship("User", back_populates="fotos")

    def __repr__(self) -> str:
        return f"<UserPhoto id={self.id} user_id={self.user_id}>"
