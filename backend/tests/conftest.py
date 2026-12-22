import pytest

from app.clinica.config import config as config_da_clinica
from app.core import security
from app.core.config import settings


@pytest.fixture(autouse=True)
def limpa_limitadores():
    """Cada teste começa com os limitadores de tentativas zerados."""
    for item in vars(security).values():
        if isinstance(item, security.InMemoryRateLimiter):
            item.requests.clear()
    yield


@pytest.fixture(autouse=True)
def sem_conferencia_de_clinica(monkeypatch):
    """Os testes do painel criam clínicas prontas para uso; os da conferência a ligam."""
    monkeypatch.setattr(config_da_clinica, "CLINICA_CONFERENCIA_LIGADA", "nao")
    monkeypatch.setattr(config_da_clinica, "CLINICA_CNPJ_PROVEDOR", "nao")  # nenhum teste chama fora


@pytest.fixture
def vitrine_ligada(monkeypatch):
    """Liga a Vitrine Pet só durante o teste."""
    monkeypatch.setattr(settings, "VITRINE_ATIVA", True)
