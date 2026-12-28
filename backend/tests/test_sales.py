from collections.abc import Callable
from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.chat import Offer, OfferStatus
from app.models.listing import Listing, ListingStatus
from app.models.notification import Notification
from app.models.sale import Review, Sale
from app.models.user import User
from app.services.public_listings import clear_impact_cache
from tests.factories import auth_headers

S = ListingStatus


def _contact(client: TestClient, buyer: User, listing: Listing) -> int:
    res = client.post(
        "/api/v1/conversations",
        headers=auth_headers(buyer),
        json={"listing_id": listing.id, "message": "Hola, me interesa"},
    )
    assert res.status_code == 201, res.text
    return int(res.json()["id"])


def _sell(client: TestClient, seller: User, listing: Listing, **body: Any) -> Any:
    return client.post(
        f"/api/v1/listings/{listing.id}/mark-sold",
        headers=auth_headers(seller),
        json={"final_price": 800000, **body},
    )


def test_mark_sold_with_buyer(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer, other = make_user(), make_user(), make_user()
    listing = make_listing(seller, price=900000)
    _contact(client, buyer, listing)
    # Una oferta pendiente de otra persona se cierra al vender
    offer = client.post(
        f"/api/v1/listings/{listing.id}/offers",
        headers=auth_headers(other),
        json={"amount": 700000},
    ).json()["offer"]

    # El comprador debe haber escrito
    assert _sell(client, seller, listing, buyer_id=make_user().id).status_code == 422
    res = _sell(client, seller, listing, buyer_id=buyer.id)
    assert res.status_code == 200, res.text
    sale = res.json()
    assert sale["role"] == "seller"
    assert sale["review_status"] == "pending"
    assert sale["other_party"]["id"] == buyer.id

    db.expire_all()
    stored = db.get(Listing, listing.id)
    assert stored is not None
    assert stored.status == S.sold
    assert stored.sold_at is not None
    assert db.get(User, seller.id).sales_count == 1  # type: ignore[union-attr]
    assert db.get(Offer, offer["id"]).status == OfferStatus.rejected  # type: ignore[union-attr]
    types = {
        n.type for n in db.scalars(select(Notification).where(Notification.user_id == buyer.id))
    }
    assert "sale_completed" in types
    # Vendida es final
    assert _sell(client, seller, listing, buyer_id=buyer.id).status_code == 409
    purchases = client.get("/api/v1/me/purchases", headers=auth_headers(buyer)).json()
    assert purchases["items"][0]["role"] == "buyer"


def test_mark_sold_outside_platform(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    listing = make_listing(seller, status=S.reserved)
    res = _sell(client, seller, listing)
    assert res.status_code == 200
    assert res.json()["review_status"] == "unavailable"
    assert res.json()["other_party"] is None


def test_only_owner_can_mark_sold(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    listing = make_listing(make_user())
    assert _sell(client, make_user(), listing).status_code == 404


def test_reviews_and_reputation(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer, stranger = make_user(), make_user(), make_user()
    listing = make_listing(seller)
    _contact(client, buyer, listing)
    sale_id = _sell(client, seller, listing, buyer_id=buyer.id).json()["id"]

    url = f"/api/v1/sales/{sale_id}/reviews"
    assert client.post(url, headers=auth_headers(stranger), json={"rating": 5}).status_code == 404
    bad = client.post(url, headers=auth_headers(buyer), json={"rating": 6})
    assert bad.status_code == 422
    ok = client.post(
        url, headers=auth_headers(buyer), json={"rating": 4, "comment": "Todo como lo describió"}
    )
    assert ok.status_code == 201, ok.text
    assert client.post(url, headers=auth_headers(buyer), json={"rating": 5}).status_code == 409
    assert client.post(url, headers=auth_headers(seller), json={"rating": 5}).status_code == 201

    db.expire_all()
    assert db.get(User, seller.id).rating_avg == 4.0  # type: ignore[union-attr]
    assert db.get(User, seller.id).rating_count == 1  # type: ignore[union-attr]
    assert db.get(User, buyer.id).rating_avg == 5.0  # type: ignore[union-attr]

    reviews = client.get(f"/api/v1/users/{seller.id}/reviews").json()
    assert reviews["total"] == 1
    assert reviews["items"][0]["comment"] == "Todo como lo describió"
    assert reviews["items"][0]["reviewee_role"] == "seller"
    sales = client.get("/api/v1/me/sales", headers=auth_headers(seller)).json()
    assert sales["items"][0]["review_status"] == "done"
    assert sales["items"][0]["their_review"]["rating"] == 4

    profile = client.get(f"/api/v1/users/{seller.id}").json()
    assert profile["rating_avg"] == 4.0
    assert profile["items_reused"] == 1


def test_review_window_and_external_sale(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    _contact(client, buyer, listing)
    sale_id = _sell(client, seller, listing, buyer_id=buyer.id).json()["id"]
    sale = db.get(Sale, sale_id)
    assert sale is not None
    sale.created_at = utcnow() - timedelta(days=31)
    db.commit()
    res = client.post(
        f"/api/v1/sales/{sale_id}/reviews", headers=auth_headers(buyer), json={"rating": 5}
    )
    assert res.status_code == 409

    external = make_listing(seller)
    ext_id = _sell(client, seller, external).json()["id"]
    res = client.post(
        f"/api/v1/sales/{ext_id}/reviews", headers=auth_headers(seller), json={"rating": 5}
    )
    assert res.status_code == 404


def test_trusted_badge_and_hidden_reviews(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    from app.services.sales import recalc_reputation

    seller = make_user()
    for _ in range(5):
        buyer = make_user()
        listing = make_listing(seller)
        _contact(client, buyer, listing)
        sale_id = _sell(client, seller, listing, buyer_id=buyer.id).json()["id"]
        client.post(
            f"/api/v1/sales/{sale_id}/reviews", headers=auth_headers(buyer), json={"rating": 5}
        )
    assert "trusted" in client.get(f"/api/v1/users/{seller.id}").json()["badges"]

    review = db.scalars(select(Review).where(Review.reviewee_id == seller.id)).first()
    assert review is not None
    review.is_hidden = True
    recalc_reputation(db, seller.id)
    db.commit()
    profile = client.get(f"/api/v1/users/{seller.id}").json()
    assert profile["rating_count"] == 4
    assert "trusted" not in profile["badges"]


def test_impact_counts_sales(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    clear_impact_cache()
    before = client.get("/api/v1/stats/impact").json()
    seller = make_user()
    _sell(client, seller, make_listing(seller, category_slug="lavadoras"))
    after = client.get("/api/v1/stats/impact").json()
    assert after["items_reused"] == before["items_reused"] + 1
    assert after["kg_reused"] == before["kg_reused"] + 60
