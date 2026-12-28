from collections.abc import Callable

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from tests.factories import auth_headers

S = ListingStatus


def test_favorite_toggle_is_idempotent_and_counts(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    headers = auth_headers(buyer)
    for _ in range(2):
        assert (
            client.put(f"/api/v1/listings/{listing.id}/favorite", headers=headers).status_code
            == 204
        )
    db.refresh(listing)
    assert listing.favorites_count == 1

    detail = client.get(f"/api/v1/listings/{listing.id}", headers=headers).json()
    assert detail["is_favorite"] is True
    cards = client.get("/api/v1/listings", headers=headers).json()["items"]
    assert cards[0]["is_favorite"] is True
    assert client.get("/api/v1/listings").json()["items"][0]["is_favorite"] is False

    for _ in range(2):
        res = client.delete(f"/api/v1/listings/{listing.id}/favorite", headers=headers)
        assert res.status_code == 204
    db.refresh(listing)
    assert listing.favorites_count == 0


def test_cannot_favorite_own_or_invisible(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    own = make_listing(seller)
    res = client.put(f"/api/v1/listings/{own.id}/favorite", headers=auth_headers(seller))
    assert res.status_code == 409
    draft = make_listing(seller, status=S.draft)
    res = client.put(f"/api/v1/listings/{draft.id}/favorite", headers=auth_headers(make_user()))
    assert res.status_code == 404
    assert client.put(f"/api/v1/listings/{own.id}/favorite").status_code == 401


def test_my_favorites_includes_sold_but_not_deleted(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    active = make_listing(seller)
    sold = make_listing(seller)
    gone = make_listing(seller)
    headers = auth_headers(buyer)
    for li in (active, sold, gone):
        client.put(f"/api/v1/listings/{li.id}/favorite", headers=headers)
    sold.status = S.sold
    gone.status = S.deleted
    db.commit()
    body = client.get("/api/v1/me/favorites", headers=headers).json()
    assert body["total"] == 2
    statuses = {i["id"]: i["status"] for i in body["items"]}
    assert statuses == {active.id: "active", sold.id: "sold"}
    assert all(i["is_favorite"] for i in body["items"])


def test_public_profile(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller = make_user(bio="Vendo lo de mi casa", phone="+573001112233")
    make_listing(seller)
    make_listing(seller, status=S.paused)
    res = client.get(f"/api/v1/users/{seller.id}")
    assert res.status_code == 200
    body = res.json()
    assert body["display_name"] == seller.display_name
    assert body["active_listings"] == 1
    assert body["bio"] == "Vendo lo de mi casa"
    assert "email" not in body
    assert "phone" not in body
    assert "new" in body["badges"]
    listings = client.get(f"/api/v1/users/{seller.id}/listings").json()
    assert listings["total"] == 1
    reviews = client.get(f"/api/v1/users/{seller.id}/reviews").json()
    assert reviews["total"] == 0


def test_suspended_or_missing_profile_is_404(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    user = make_user()
    user.status = UserStatus.suspended
    db.commit()
    assert client.get(f"/api/v1/users/{user.id}").status_code == 404
    assert client.get("/api/v1/users/999999").status_code == 404
    # /users/me sigue funcionando (no lo captura /users/{id})
    assert client.get("/api/v1/users/me", headers=auth_headers(make_user())).status_code == 200
