import os
from datetime import datetime, timedelta, timezone
from typing import Any, Optional, Union
import bcrypt
import jwt
from app.core.config import settings


# Valor guardado no lugar do hash quando a conta nasce pelo Google. Não é um hash de bcrypt,
# então nenhuma senha confere com ele (verify_password devolve False).
SENHA_INDISPONIVEL = "!conta-criada-pelo-google"


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifica se a senha em texto plano confere com a hash armazenada usando bcrypt direto."""
    try:
        pwd_bytes = plain_password.encode("utf-8")[:72]
        hash_bytes = hashed_password.encode("utf-8")
        return bcrypt.checkpw(pwd_bytes, hash_bytes)
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    """Gera o hash seguro da senha fornecida usando bcrypt direto."""
    pwd_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode("utf-8")


def create_access_token(
    subject: Union[str, Any],
    expires_delta: Optional[timedelta] = None,
    role: Optional[str] = None,
    extra: Optional[dict] = None,
) -> str:
    """Cria um token JWT assinado para o subject (user_id ou clinic_id)."""
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(
            minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
        )

    # "iat" = hora do login: a exclusão de conta só aceita login recente.
    to_encode = {"exp": expire, "iat": datetime.now(timezone.utc), "sub": str(subject)}
    if role:
        to_encode["role"] = role
    if extra:
        to_encode.update({k: v for k, v in extra.items() if k not in ("exp", "sub", "role")})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt



# Folga de relógio entre servidores: um token "emitido" até 60 s no futuro ainda vale.
TOLERANCIA_RELOGIO_SEGUNDOS = 60


def decode_access_token(token: str) -> Optional[dict]:
    """Decodifica e valida o token JWT."""
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
            leeway=TOLERANCIA_RELOGIO_SEGUNDOS,
        )
        return payload
    except (jwt.PyJWTError, Exception):
        return None


import time
from collections import defaultdict
from threading import Lock
from fastapi import Request


class InMemoryRateLimiter:
    """Rate limiter em memória baseado em sliding window e thread-safe."""

    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.requests = defaultdict(list)
        self.lock = Lock()

    def is_allowed(self, key: str) -> bool:
        now = time.time()
        with self.lock:
            # Remove timestamps fora da janela
            self.requests[key] = [
                t for t in self.requests[key] if now - t < self.window_seconds
            ]
            if len(self.requests[key]) >= self.max_requests:
                return False
            self.requests[key].append(now)
            return True

    def reset(self, key: str):
        with self.lock:
            self.requests.pop(key, None)


def get_client_ip(request: Request) -> str:
    """IP usado como chave dos limitadores.

    No Render a API fica atrás da Cloudflare, que define CF-Connecting-IP com o IP de quem
    conectou. Fora do Render vale o IP da própria conexão.
    """
    if os.getenv("RENDER"):
        cf_ip = request.headers.get("cf-connecting-ip")
        if cf_ip:
            return cf_ip.strip()
    return request.client.host if request.client else "127.0.0.1"


# Limitadores dedicados para endpoints sensíveis de autenticação e rotas públicas
login_rate_limiter = InMemoryRateLimiter(max_requests=15, window_seconds=60)
register_rate_limiter = InMemoryRateLimiter(max_requests=10, window_seconds=600)
public_qr_rate_limiter = InMemoryRateLimiter(max_requests=60, window_seconds=60)
# Limites por conta, independentes do IP de origem
# Entrada com o Google: limite próprio, para não travar o login por senha de quem divide a rede
google_rate_limiter = InMemoryRateLimiter(max_requests=15, window_seconds=60)
login_account_limiter = InMemoryRateLimiter(max_requests=10, window_seconds=900)
password_change_limiter = InMemoryRateLimiter(max_requests=5, window_seconds=900)
# Pedidos de vínculo da clínica com um pet (acertos e erros contam), por clínica
vinculo_limiter = InMemoryRateLimiter(max_requests=20, window_seconds=3600)

