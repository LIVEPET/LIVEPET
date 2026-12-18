"""Chave VITRINE_ATIVA: desligada, o marketplace não lê, não grava e não apaga anúncios."""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import event

from app.api.routers.marketplace import process_listing_lifecycle
from app.core.config import Settings, settings
from app.core.security import create_access_token
from app.main import app
from app.models.marketplace_listing import MarketplaceListing
from app.models.user import User
from tests.test_marketplace import client, db_session, engine  # noqa: F401  (fixtures reaproveitadas)

PREFIXOS = ["/api/v1/marketplace", "/marketplace"]
PERFIS = ["visitante", "logado", "autor"]


@pytest.fixture
def desligada(monkeypatch):
    monkeypatch.setattr(settings, "VITRINE_ATIVA", False)


@pytest.fixture
def ligada(monkeypatch):
    monkeypatch.setattr(settings, "VITRINE_ATIVA", True)


@pytest.fixture
def cenario(db_session):
    """Um autor com dois anúncios antigos (um já vencido) e um segundo tutor."""
    autor = User(nome="Autor Exemplo", email="autor@example.com", senha_hash="x", telefone="00000000000")
    outro = User(nome="Outro Exemplo", email="outro@example.com", senha_hash="x")
    db_session.add_all([autor, outro])
    db_session.commit()

    antigo = datetime.now(timezone.utc) - timedelta(days=90)
    comum = {"user_id": autor.id, "especie": "Gato", "tipo": "adocao", "preco": 0.0, "criado_em": antigo}
    ativo = MarketplaceListing(titulo="Anúncio antigo ativo", status="active", **comum)
    vencido = MarketplaceListing(
        titulo="Anúncio antigo sem resposta",
        status="pending_confirmation",
        confirmacao_enviada_em=datetime.now(timezone.utc) - timedelta(hours=72),
        **comum,
    )
    db_session.add_all([ativo, vencido])
    db_session.commit()

    def headers(perfil):
        user = {"visitante": None, "logado": outro, "autor": autor}[perfil]
        return {"Authorization": f"Bearer {create_access_token(user.id)}"} if user else {}

    return {"ativo": ativo.id, "vencido": vencido.id, "headers": headers}


def fotografia(db_session):
    db_session.expire_all()
    return [
        (a.id, a.titulo, a.status, a.criado_em, a.confirmacao_enviada_em)
        for a in db_session.query(MarketplaceListing).order_by(MarketplaceListing.id)
    ]


def chamadas(prefixo, listing_id):
    novo = {"titulo": "Anúncio novo", "especie": "Gato"}
    return [
        ("GET", f"{prefixo}/listings", None),
        ("GET", f"{prefixo}/listings?q=antigo&especie=Gato&tipo=adocao", None),
        ("GET", f"{prefixo}/my-listings", None),
        ("POST", f"{prefixo}/listings", novo),
        ("POST", f"{prefixo}/listings", {}),
        ("DELETE", f"{prefixo}/listings/{listing_id}", None),
        ("POST", f"{prefixo}/listings/{listing_id}/confirm", {"acao": "renovar"}),
        ("POST", f"{prefixo}/listings/{listing_id}/confirm", {"acao": "encerrar"}),
    ]


def test_desligada_e_o_padrao(monkeypatch):
    monkeypatch.delenv("VITRINE_ATIVA", raising=False)
    assert Settings(_env_file=None).VITRINE_ATIVA is False


def test_lista_de_rotas_do_marketplace_esta_coberta():
    """Rota nova precisa entrar em `chamadas` acima."""
    rotas = {
        (metodo.upper(), caminho)
        for caminho, metodos in app.openapi()["paths"].items()
        if "marketplace" in caminho
        for metodo in metodos
    }
    esperadas = {
        (metodo, f"{prefixo}{sufixo}")
        for prefixo in PREFIXOS
        for metodo, sufixo in [
            ("GET", "/listings"),
            ("GET", "/my-listings"),
            ("POST", "/listings"),
            ("DELETE", "/listings/{listing_id}"),
            ("POST", "/listings/{listing_id}/confirm"),
        ]
    }
    assert rotas == esperadas


@pytest.mark.parametrize("perfil", PERFIS)
@pytest.mark.parametrize("prefixo", PREFIXOS)
def test_desligada_nao_le_nao_grava_nao_apaga(client, db_session, cenario, desligada, prefixo, perfil):
    antes = fotografia(db_session)
    headers = cenario["headers"](perfil)
    db_session.expunge_all()
    consultas = []

    def anota(conn, cursor, statement, parameters, context, executemany):
        consultas.append(statement)

    event.listen(engine, "before_cursor_execute", anota)
    try:
        for alvo in ("ativo", "vencido"):
            for metodo, url, corpo in chamadas(prefixo, cenario[alvo]):
                res = client.request(metodo, url, json=corpo, headers=headers)
                assert res.status_code == 404, (metodo, url)
                assert res.json() == {"detail": "A Vitrine Pet está indisponível no momento."}
    finally:
        event.remove(engine, "before_cursor_execute", anota)

    assert not [c for c in consultas if "marketplace_listings" in c]
    assert fotografia(db_session) == antes


def test_desligada_o_ciclo_de_vida_nao_roda(db_session, cenario, desligada):
    antes = fotografia(db_session)
    process_listing_lifecycle(db_session)
    assert fotografia(db_session) == antes


def test_ligada_visitante(client, db_session, cenario, ligada):
    res = client.get("/api/v1/marketplace/listings")
    assert res.status_code == 200
    assert [a["id"] for a in res.json()] == [cenario["ativo"]]
    assert client.get("/api/v1/marketplace/my-listings").status_code == 401
    assert client.post("/api/v1/marketplace/listings", json={"titulo": "Teste", "especie": "Gato"}).status_code == 401


def test_ligada_logado(client, db_session, cenario, ligada):
    headers = cenario["headers"]("logado")
    assert [a["is_owner"] for a in client.get("/api/v1/marketplace/listings", headers=headers).json()] == [False]
    assert client.get("/api/v1/marketplace/my-listings", headers=headers).json() == []
    alheio = f"/api/v1/marketplace/listings/{cenario['ativo']}"
    assert client.delete(alheio, headers=headers).status_code == 403
    assert client.post(f"{alheio}/confirm", json={"acao": "encerrar"}, headers=headers).status_code == 403


def test_ligada_autor(client, db_session, cenario, ligada):
    headers = cenario["headers"]("autor")
    meus = client.get("/api/v1/marketplace/my-listings", headers=headers)
    assert meus.status_code == 200
    assert [a["id"] for a in meus.json()] == [cenario["ativo"]]
    criado = client.post(
        "/api/v1/marketplace/listings", json={"titulo": "Anúncio novo", "especie": "Gato"}, headers=headers
    )
    assert criado.status_code == 201
    assert client.delete(f"/api/v1/marketplace/listings/{criado.json()['id']}", headers=headers).status_code == 200
