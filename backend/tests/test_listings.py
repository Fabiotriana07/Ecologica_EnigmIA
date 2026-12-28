from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.listing import Listing, ListingStatus
from app.models.user import User
from tests.factories import DEFAULT_PASSWORD, auth_headers, category, city, jpeg_bytes

S = ListingStatus


def _create(client: TestClient, user: User, slug: str, db: Session, **extra: Any) -> Any:
    body = {"category_id": category(db, slug).id, **extra}
    return client.post("/api/v1/listings", headers=auth_headers(user), json=body)


def _fill(db: Session) -> dict[str, Any]:
    return {
        "title": "Lavadora Haceb 18 kg carga superior",
        "description": "Lava perfecto, la vendo porque me mudé a un apartamento más pequeño.",
        "brand": "Haceb",
        "condition": "good",
        "functional_status": "working",
        "price": 650000,
        "is_negotiable": True,
        "attributes": {"capacity_kg": 18, "load_type": "Carga superior"},
        "city_id": city(db).id,
        "delivery_options": ["pickup", "seller_delivers"],
    }


# --- Crear y publicar ------------------------------------------------------------------------


def test_create_draft_requires_leaf_category(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    user = make_user()
    res = _create(client, user, "lavado-y-secado", db)
    assert res.status_code == 422
    assert "category_id" in res.json()["error"]["fields"]
    res = client.post("/api/v1/listings", headers=auth_headers(user), json={"category_id": 99999})
    assert res.status_code == 422


def test_draft_to_active_full_flow(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    user = make_user()
    headers = auth_headers(user)
    res = _create(client, user, "lavadoras", db, title="Lavadora")
    assert res.status_code == 201, res.text
    draft = res.json()
    assert draft["status"] == "draft"
    assert {"description", "price", "images", "attributes.capacity_kg"} <= set(
        draft["publish_issues"]
    )

    # Publicar sin datos ni fotos: 422 con lo que falta
    res = client.post(f"/api/v1/listings/{draft['id']}/publish", headers=headers)
    assert res.status_code == 422
    assert "images" in res.json()["error"]["fields"]

    res = client.patch(f"/api/v1/listings/{draft['id']}", headers=headers, json=_fill(db))
    assert res.status_code == 200, res.text
    assert res.json()["slug"] == "lavadora-haceb-18-kg-carga-superior"
    assert list(res.json()["publish_issues"]) == ["images"]

    up = client.post(
        f"/api/v1/listings/{draft['id']}/images",
        headers=headers,
        files={"file": ("foto.jpg", jpeg_bytes(), "image/jpeg")},
    )
    assert up.status_code == 201, up.text

    res = client.post(f"/api/v1/listings/{draft['id']}/publish", headers=headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "active"
    assert body["published_at"]
    assert body["expires_at"]
    assert body["publish_issues"] == {}


def test_publish_requires_verified_email(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user(verified=False)
    listing = make_listing(user, status=S.draft)
    res = client.post(f"/api/v1/listings/{listing.id}/publish", headers=auth_headers(user))
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "EMAIL_NOT_VERIFIED"


def test_active_listing_limit(
    client: TestClient,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "max_active_listings", 1)
    user = make_user()
    make_listing(user, status=S.active)
    draft = make_listing(user, status=S.draft)
    res = client.post(f"/api/v1/listings/{draft.id}/publish", headers=auth_headers(user))
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "LIMIT_EXCEEDED"


# --- Permisos --------------------------------------------------------------------------------


def test_other_user_cannot_see_or_edit(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    owner, other = make_user(), make_user()
    listing = make_listing(owner, status=S.draft)
    headers = auth_headers(other)
    assert client.get(f"/api/v1/me/listings/{listing.id}", headers=headers).status_code == 404
    res = client.patch(f"/api/v1/listings/{listing.id}", headers=headers, json={"price": 2000})
    assert res.status_code == 404
    assert client.delete(f"/api/v1/listings/{listing.id}", headers=headers).status_code == 404
    res = client.post(
        f"/api/v1/listings/{listing.id}/images",
        headers=headers,
        files={"file": ("a.jpg", jpeg_bytes(100, 100), "image/jpeg")},
    )
    assert res.status_code == 404


# --- Máquina de estados ----------------------------------------------------------------------

TRANSITION_CASES = [
    ("pause", S.active, 200, "paused"),
    ("pause", S.paused, 409, None),
    ("pause", S.draft, 409, None),
    ("resume", S.paused, 200, "active"),
    ("resume", S.active, 409, None),
    ("renew", S.expired, 200, "active"),
    ("renew", S.active, 409, None),
    ("publish", S.active, 409, None),
    ("publish", S.sold, 409, None),
    ("pause", S.sold, 409, None),
    ("pause", S.hidden, 409, None),
]


@pytest.mark.parametrize(("action", "start", "code", "final"), TRANSITION_CASES)
def test_transitions(
    client: TestClient,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
    action: str,
    start: ListingStatus,
    code: int,
    final: str | None,
) -> None:
    user = make_user()
    listing = make_listing(user, status=start)
    res = client.post(f"/api/v1/listings/{listing.id}/{action}", headers=auth_headers(user))
    assert res.status_code == code, res.text
    if final:
        assert res.json()["status"] == final
    else:
        assert res.json()["error"]["code"] == "INVALID_STATE_TRANSITION"


def test_delete_soft_and_sold_cannot_be_deleted(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    user = make_user()
    headers = auth_headers(user)
    listing = make_listing(user)
    assert client.delete(f"/api/v1/listings/{listing.id}", headers=headers).status_code == 204
    db.expire_all()
    stored = db.get(Listing, listing.id)
    assert stored is not None
    assert stored.status == S.deleted
    assert stored.deleted_at is not None
    assert client.get(f"/api/v1/me/listings/{listing.id}", headers=headers).status_code == 404

    sold = make_listing(user, status=S.sold)
    res = client.delete(f"/api/v1/listings/{sold.id}", headers=headers)
    assert res.status_code == 409


def test_sold_or_hidden_cannot_be_edited(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    for status in (S.sold, S.hidden, S.reserved):
        listing = make_listing(user, status=status)
        res = client.patch(
            f"/api/v1/listings/{listing.id}", headers=auth_headers(user), json={"price": 5000}
        )
        assert res.status_code == 409, status


# --- Validación ------------------------------------------------------------------------------


def test_attribute_validation(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.draft, category_slug="televisores")
    res = client.patch(
        f"/api/v1/listings/{listing.id}",
        headers=auth_headers(user),
        json={
            "attributes": {
                "screen_size_in": 5,
                "resolution": "16K",
                "smart_tv": "quizás",
                "color": "negro",
            }
        },
    )
    assert res.status_code == 422
    fields = res.json()["error"]["fields"]
    assert fields["attributes.screen_size_in"] == "Debe ser mayor o igual a 10."
    assert fields["attributes.resolution"] == "Elige una opción de la lista."
    assert fields["attributes.smart_tv"] == "Debe ser sí o no."
    assert "attributes.color" in fields


def test_required_attribute_at_publish(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.draft, attributes={})
    res = client.post(f"/api/v1/listings/{listing.id}/publish", headers=auth_headers(user))
    assert res.status_code == 422
    assert res.json()["error"]["fields"] == {
        "attributes.screen_size_in": "Este campo es obligatorio."
    }


def test_fault_description_required_when_not_working(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.active)
    headers = auth_headers(user)
    res = client.patch(
        f"/api/v1/listings/{listing.id}",
        headers=headers,
        json={"functional_status": "partially_working"},
    )
    assert res.status_code == 422
    assert "fault_description" in res.json()["error"]["fields"]
    res = client.patch(
        f"/api/v1/listings/{listing.id}",
        headers=headers,
        json={
            "functional_status": "partially_working",
            "fault_description": "El control remoto no enciende, la tele sí.",
        },
    )
    assert res.status_code == 200


def test_uppercase_title_rejected(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.active)
    res = client.patch(
        f"/api/v1/listings/{listing.id}",
        headers=auth_headers(user),
        json={"title": "VENDO NEVERA BARATA YA"},
    )
    assert res.status_code == 422
    assert res.json()["error"]["fields"]["title"] == "Evita escribir todo en mayúsculas."


def test_price_bounds_and_year(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.draft)
    headers = auth_headers(user)
    res = client.patch(f"/api/v1/listings/{listing.id}", headers=headers, json={"price": 500})
    assert res.json()["error"]["fields"]["price"] == "Debe ser mayor o igual a 1.000."
    res = client.patch(f"/api/v1/listings/{listing.id}", headers=headers, json={"year": 2099})
    assert "year" in res.json()["error"]["fields"]


def test_category_change_only_in_draft(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    user = make_user()
    headers = auth_headers(user)
    draft = make_listing(user, status=S.draft)
    res = client.patch(
        f"/api/v1/listings/{draft.id}",
        headers=headers,
        json={"category_id": category(db, "neveras").id},
    )
    assert res.status_code == 200
    assert res.json()["category"]["slug"] == "neveras"
    # Los atributos de televisor ya no aplican y se descartan
    assert res.json()["attributes"] == {}

    active = make_listing(user, status=S.active)
    res = client.patch(
        f"/api/v1/listings/{active.id}",
        headers=headers,
        json={"category_id": category(db, "neveras").id},
    )
    assert res.status_code == 422


def test_price_drop_marks_previous_price(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=S.active, price=900000)
    headers = auth_headers(user)
    res = client.patch(f"/api/v1/listings/{listing.id}", headers=headers, json={"price": 750000})
    assert res.json()["previous_price"] == 900000
    res = client.patch(f"/api/v1/listings/{listing.id}", headers=headers, json={"price": 950000})
    assert res.json()["previous_price"] is None


# --- Mis publicaciones -----------------------------------------------------------------------


def test_my_listings_with_counts(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user, other = make_user(), make_user()
    make_listing(user, status=S.active)
    make_listing(user, status=S.active)
    make_listing(user, status=S.draft)
    make_listing(user, status=S.deleted)
    make_listing(other, status=S.active)
    res = client.get("/api/v1/me/listings", headers=auth_headers(user))
    body = res.json()
    assert body["total"] == 3
    assert body["counts"]["active"] == 2
    assert body["counts"]["draft"] == 1
    assert "deleted" not in body["counts"]
    res = client.get("/api/v1/me/listings?status=draft", headers=auth_headers(user))
    assert res.json()["total"] == 1


def test_delete_account_retires_listings(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    user = make_user()
    active = make_listing(user, status=S.active)
    sold = make_listing(user, status=S.sold)
    res = client.request(
        "DELETE",
        "/api/v1/users/me",
        headers=auth_headers(user),
        json={"password": DEFAULT_PASSWORD},
    )
    assert res.status_code == 204
    db.expire_all()
    assert db.get(Listing, active.id).status == S.deleted  # type: ignore[union-attr]
    assert db.get(Listing, sold.id).status == S.sold  # type: ignore[union-attr]
