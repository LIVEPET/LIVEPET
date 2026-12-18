import pytest

from tests.test_lineages import (  # noqa: F401  (fixtures reaproveitadas)
    client, db_session, pet_filhote, pet_pai, setup_db, tutor_a, tutor_b,
)
from app.core.security import create_access_token
from app.models.marketplace_listing import MarketplaceListing
from app.models.pet import Pet


def auth(user):
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def request_father(client, tutor, child, father):
    res = client.post(
        "/api/v1/lineages/requests",
        json={"filhote_pet_id": child.id, "ascendente_token": father.token_publico, "tipo_vinculo": "pai"},
        headers=auth(tutor),
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_requester_cannot_approve_own_request(client, tutor_b, pet_pai, pet_filhote):
    request_id = request_father(client, tutor_b, pet_filhote, pet_pai)
    res = client.post(f"/api/v1/lineages/requests/{request_id}/approve", headers=auth(tutor_b))
    assert res.status_code == 403


def test_saving_pedigree_does_not_verify_or_link(client, tutor_b, pet_pai, pet_filhote):
    res = client.put(
        f"/api/v1/lineages/pets/{pet_filhote.id}",
        json={"pai_nome": "Digitado", "pai_pet_id": pet_pai.id, "status_verificacao": "aprovado"},
        headers=auth(tutor_b),
    )
    assert res.status_code == 200
    assert res.json()["status_verificacao"] == "declaratorio"
    assert res.json()["pai_pet_id"] is None


def test_renaming_linked_parent_drops_the_link(client, tutor_a, tutor_b, pet_pai, pet_filhote):
    request_id = request_father(client, tutor_b, pet_filhote, pet_pai)
    client.post(f"/api/v1/lineages/requests/{request_id}/approve", headers=auth(tutor_a))
    url = f"/api/v1/lineages/pets/{pet_filhote.id}"

    kept = client.put(url, json={"pai_nome": pet_pai.nome, "pai_titulos": "Campeão"}, headers=auth(tutor_b)).json()
    assert (kept["status_verificacao"], kept["pai_pet_id"]) == ("aprovado", pet_pai.id)

    changed = client.put(url, json={"pai_nome": "Outro nome"}, headers=auth(tutor_b)).json()
    assert (changed["status_verificacao"], changed["pai_pet_id"]) == ("declaratorio", None)


def test_code_search_needs_the_full_code(client, db_session, tutor_b, pet_pai):
    url = "/api/v1/lineages/search-by-token/"
    for code in ("%25", "%25%25%25%25%25%25%25%25", "PAI", "________"):
        assert client.get(url + code, headers=auth(tutor_b)).status_code == 404

    pet_pai.token_publico = "abcdef0123456789abcdef0123456789"
    db_session.commit()
    for code in ("CBKC-ABCDEF01", "abcdef01", pet_pai.token_publico):
        assert client.get(url + code, headers=auth(tutor_b)).status_code == 200
    assert client.get(url + "abcdef0", headers=auth(tutor_b)).status_code == 404


@pytest.mark.usefixtures("vitrine_ligada")
def test_dog_filter_matches_both_names(client, db_session, tutor_a):
    for especie in ("Cão", "Cachorro", "Gato"):
        db_session.add(MarketplaceListing(
            user_id=tutor_a.id, titulo=especie, especie=especie, tipo="adocao", status="active",
            raca="SRD", idade_meses=3, sexo="Macho", cidade="Goiânia", descricao="x" * 20,
        ))
    db_session.commit()
    res = client.get("/api/v1/marketplace/listings", params={"especie": "Cachorro"})
    assert sorted(item["titulo"] for item in res.json()) == ["Cachorro", "Cão"]
