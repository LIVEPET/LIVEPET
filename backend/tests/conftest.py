import pytest

from app.core import security


@pytest.fixture(autouse=True)
def limpa_limitadores():
    """Cada teste começa com os limitadores de tentativas zerados."""
    for item in vars(security).values():
        if isinstance(item, security.InMemoryRateLimiter):
            item.requests.clear()
    yield
