from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from app.core.database import Base


class PasswordResetCode(Base):
    """Código de verificação do "Esqueci minha senha". Só o hash do código é guardado."""

    __tablename__ = "password_reset_codes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    codigo_hash = Column(String(64), nullable=False)
    expira_em = Column(DateTime(timezone=True), nullable=False)
    tentativas = Column(Integer, nullable=False, default=0, server_default="0")
    usado_em = Column(DateTime(timezone=True), nullable=True)
    criado_em = Column(DateTime(timezone=True), nullable=False)
