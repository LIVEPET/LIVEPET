from tests.test_lineages import (  # noqa: F401  (fixtures reaproveitadas)
    client, db_session, pet_filhote, pet_pai, setup_db, tutor_a, tutor_b,
)
from app.core.security import create_access_token
from app.main import app


def auth(user):
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def request_father(client, tutor, child, father):
    res = client.post(
        "/api/v1/lineages/requests",
        json={"filhote_pet_id": child.id, "ascendente_pet_id": father.id, "tipo_vinculo": "pai"},
        headers=auth(tutor),
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_pedigree_is_only_for_the_pet_tutor(client, tutor_a, tutor_b, pet_filhote):
    url = f"/api/v1/lineages/pets/{pet_filhote.id}"
    assert client.get(url).status_code == 401
    assert client.get(url, headers=auth(tutor_a)).status_code == 403
    assert client.get(url, headers=auth(tutor_b)).status_code == 200
    assert client.get("/api/v1/lineages/pets/999999", headers=auth(tutor_b)).status_code == 404


def test_search_result_shows_only_the_summary(client, tutor_b, pet_pai):
    res = client.get(f"/api/v1/lineages/search-by-token/{pet_pai.token_publico}", headers=auth(tutor_b))
    assert res.status_code == 200
    assert sorted(res.json()) == [
        "especie", "foto_url", "id", "nome", "porte", "raca", "sexo",
        "tutor_canil", "tutor_cidade", "tutor_id", "tutor_nome",
    ]


def test_answered_request_cannot_be_approved_again(client, tutor_a, tutor_b, pet_pai, pet_filhote):
    request_id = request_father(client, tutor_b, pet_filhote, pet_pai)
    approve = f"/api/v1/lineages/requests/{request_id}/approve"
    assert client.post(approve, headers=auth(tutor_a)).status_code == 200
    assert client.post(approve, headers=auth(tutor_a)).status_code == 409

    reject = f"/api/v1/lineages/requests/{request_id}/reject"
    assert client.post(reject, headers=auth(tutor_a)).status_code == 200
    assert client.post(approve, headers=auth(tutor_a)).status_code == 409
    lineage = client.get(f"/api/v1/lineages/pets/{pet_filhote.id}", headers=auth(tutor_b)).json()
    assert lineage is None or lineage["pai_pet_id"] is None


def test_matchpet_is_not_part_of_the_published_api():
    paths = app.openapi()["paths"]
    assert paths
    assert not [p for p in paths if "swipes" in p or "matches" in p]
