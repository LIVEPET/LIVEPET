import pytest

from app.core import security
from app.core.config import settings


@pytest.fixture(autouse=True)
def limpa_limitadores():
    """Cada teste começa com os limitadores de tentativas zerados."""
    for item in vars(security).values():
        if isinstance(item, security.InMemoryRateLimiter):
            item.requests.clear()
    yield


@pytest.fixture
def vitrine_ligada(monkeypatch):
    """Liga a Vitrine Pet só durante o teste."""
    monkeypatch.setattr(settings, "VITRINE_ATIVA", True)
