from collections.abc import Callable
from datetime import timedelta
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.jobs.tasks import daily_cleanup, expire_listings, notify_expiring
from app.models.chat import Offer, OfferStatus
from app.models.listing import Listing, ListingStatus
from app.models.notification import Notification
from app.models.user import User, UserStatus
from app.services.offers import expire_offers
from tests.factories import auth_headers

S = ListingStatus


def _start(
    client: TestClient, buyer: User, listing: Listing, text: str = "Hola, ¿sigue disponible?"
) -> Any:
    return client.post(
        "/api/v1/conversations",
        headers=auth_headers(buyer),
        json={"listing_id": listing.id, "message": text},
    )


def _counters(client: TestClient, user: User) -> dict[str, int]:
    return client.get("/api/v1/me/counters", headers=auth_headers(user)).json()


# --- Conversaciones --------------------------------------------------------------------------


def test_conversation_flow_and_unread(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    res = _start(client, buyer, listing)
    assert res.status_code == 201, res.text
    conv = res.json()
    assert conv["role"] == "buyer"
    assert conv["permissions"]["can_offer"] is True

    # Reutiliza la conversación
    again = _start(client, buyer, listing, "¿Dónde lo puedo ver?")
    assert again.json()["id"] == conv["id"]

    assert _counters(client, seller) == {"unread_messages": 1, "unread_notifications": 1}
    seller_list = client.get("/api/v1/conversations", headers=auth_headers(seller)).json()
    assert seller_list["items"][0]["unread_count"] == 2
    assert seller_list["items"][0]["role"] == "seller"
    assert seller_list["items"][0]["last_message_preview"] == "¿Dónde lo puedo ver?"

    msgs = client.get(
        f"/api/v1/conversations/{conv['id']}/messages", headers=auth_headers(seller)
    ).json()
    assert [m["body"] for m in msgs] == ["Hola, ¿sigue disponible?", "¿Dónde lo puedo ver?"]
    assert msgs[0]["is_mine"] is False

    # Responder marca como leído lo anterior para quien responde
    reply = client.post(
        f"/api/v1/conversations/{conv['id']}/messages",
        headers=auth_headers(seller),
        json={"body": "Sí, en Laureles"},
    )
    assert reply.status_code == 201
    assert reply.json()["is_mine"] is True
    assert _counters(client, seller)["unread_messages"] == 0
    assert _counters(client, buyer)["unread_messages"] == 1

    after = client.get(
        f"/api/v1/conversations/{conv['id']}/messages",
        params={"after_id": msgs[-1]["id"]},
        headers=auth_headers(buyer),
    ).json()
    assert [m["body"] for m in after] == ["Sí, en Laureles"]

    client.post(f"/api/v1/conversations/{conv['id']}/read", headers=auth_headers(buyer))
    assert _counters(client, buyer) == {"unread_messages": 0, "unread_notifications": 0}


def test_message_notifications_are_grouped(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    for i in range(3):
        _start(client, buyer, listing, f"mensaje {i}")
    rows = db.scalars(select(Notification).where(Notification.user_id == seller.id)).all()
    assert len(rows) == 1
    assert rows[0].type == "message_received"


def test_cannot_contact_own_or_unavailable(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    own = make_listing(seller)
    assert _start(client, seller, own).status_code == 409
    sold = make_listing(seller, status=S.sold)
    assert _start(client, make_user(), sold).status_code == 404
    reserved = make_listing(seller, status=S.reserved)
    assert _start(client, make_user(), reserved).status_code == 201


def test_third_party_cannot_read(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer, intruder = make_user(), make_user(), make_user()
    conv = _start(client, buyer, make_listing(seller)).json()
    headers = auth_headers(intruder)
    assert client.get(f"/api/v1/conversations/{conv['id']}", headers=headers).status_code == 404
    res = client.get(f"/api/v1/conversations/{conv['id']}/messages", headers=headers)
    assert res.status_code == 404
    res = client.post(
        f"/api/v1/conversations/{conv['id']}/messages", headers=headers, json={"body": "hola"}
    )
    assert res.status_code == 404


def test_no_messages_when_listing_hidden_or_user_suspended(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    conv = _start(client, buyer, listing).json()
    listing.status = S.hidden
    db.commit()
    res = client.post(
        f"/api/v1/conversations/{conv['id']}/messages",
        headers=auth_headers(buyer),
        json={"body": "¿hola?"},
    )
    assert res.status_code == 409
    # El historial sigue visible
    res = client.get(f"/api/v1/conversations/{conv['id']}/messages", headers=auth_headers(buyer))
    assert len(res.json()) == 1
    listing.status = S.active
    seller.status = UserStatus.suspended
    db.commit()
    res = client.post(
        f"/api/v1/conversations/{conv['id']}/messages",
        headers=auth_headers(buyer),
        json={"body": "¿hola?"},
    )
    assert res.status_code == 409


# --- Ofertas ---------------------------------------------------------------------------------


def _offer(client: TestClient, buyer: User, listing: Listing, amount: int) -> Any:
    return client.post(
        f"/api/v1/listings/{listing.id}/offers",
        headers=auth_headers(buyer),
        json={"amount": amount, "message": "¿Me lo dejas en eso?"},
    )


def test_offer_validation(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    low = _offer(client, buyer, listing, 400000)
    assert low.status_code == 422
    assert low.json()["error"]["fields"]["amount"] == "La oferta mínima es $ 500.000."
    assert _offer(client, buyer, listing, 1000000).status_code == 422
    assert _offer(client, seller, listing, 800000).status_code == 409
    ok = _offer(client, buyer, listing, 800000)
    assert ok.status_code == 201, ok.text
    # Una sola pendiente por comprador
    assert _offer(client, buyer, listing, 850000).status_code == 409
    detail = client.get(
        f"/api/v1/conversations/{ok.json()['conversation_id']}", headers=auth_headers(buyer)
    ).json()
    assert detail["pending_offer"]["amount"] == 800000
    assert detail["permissions"]["can_offer"] is False
    msgs = client.get(
        f"/api/v1/conversations/{ok.json()['conversation_id']}/messages",
        headers=auth_headers(seller),
    ).json()
    assert msgs[-1]["kind"] == "offer"
    assert msgs[-1]["offer"]["amount"] == 800000


def test_accept_reserves_and_rejects_others(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, b1, b2 = make_user(), make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    o1 = _offer(client, b1, listing, 900000).json()["offer"]
    o2 = _offer(client, b2, listing, 700000).json()["offer"]
    # Solo el vendedor acepta
    assert (
        client.post(f"/api/v1/offers/{o1['id']}/accept", headers=auth_headers(b2)).status_code
        == 404
    )
    res = client.post(f"/api/v1/offers/{o1['id']}/accept", headers=auth_headers(seller))
    assert res.status_code == 200
    assert res.json()["status"] == "accepted"
    db.expire_all()
    assert db.get(Listing, listing.id).status == S.reserved  # type: ignore[union-attr]
    assert db.get(Listing, listing.id).reserved_for_id == b1.id  # type: ignore[union-attr]
    assert db.get(Offer, o2["id"]).status == OfferStatus.rejected  # type: ignore[union-attr]
    types_b1 = {
        n.type for n in db.scalars(select(Notification).where(Notification.user_id == b1.id))
    }
    types_b2 = {
        n.type for n in db.scalars(select(Notification).where(Notification.user_id == b2.id))
    }
    assert "offer_accepted" in types_b1
    assert "offer_rejected" in types_b2
    # Ya no se puede aceptar otra vez
    assert (
        client.post(f"/api/v1/offers/{o1['id']}/accept", headers=auth_headers(seller)).status_code
        == 409
    )


def test_reject_and_withdraw(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    offer = _offer(client, buyer, listing, 800000).json()["offer"]
    res = client.post(f"/api/v1/offers/{offer['id']}/reject", headers=auth_headers(seller))
    assert res.json()["status"] == "rejected"
    offer2 = _offer(client, buyer, listing, 850000).json()["offer"]
    assert (
        client.post(
            f"/api/v1/offers/{offer2['id']}/withdraw", headers=auth_headers(seller)
        ).status_code
        == 404
    )
    res = client.post(f"/api/v1/offers/{offer2['id']}/withdraw", headers=auth_headers(buyer))
    assert res.json()["status"] == "withdrawn"


def test_offers_expire(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    offer_id = _offer(client, buyer, listing, 800000).json()["offer"]["id"]
    offer = db.get(Offer, offer_id)
    assert offer is not None
    offer.expires_at = utcnow() - timedelta(minutes=1)
    db.commit()
    assert expire_offers(db) == 1
    db.expire_all()
    assert db.get(Offer, offer_id).status == OfferStatus.expired  # type: ignore[union-attr]


def test_deleting_listing_closes_pending_offers(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    offer_id = _offer(client, buyer, listing, 800000).json()["offer"]["id"]
    assert (
        client.delete(f"/api/v1/listings/{listing.id}", headers=auth_headers(seller)).status_code
        == 204
    )
    db.expire_all()
    assert db.get(Offer, offer_id).status == OfferStatus.rejected  # type: ignore[union-attr]


# --- Reservas --------------------------------------------------------------------------------


def test_reserve_for_interested_buyer(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer, stranger = make_user(), make_user(), make_user()
    listing = make_listing(seller)
    _start(client, buyer, listing)
    headers = auth_headers(seller)
    interested = client.get(f"/api/v1/listings/{listing.id}/interested", headers=headers).json()
    assert [i["user_id"] for i in interested] == [buyer.id]
    bad = client.post(
        f"/api/v1/listings/{listing.id}/reserve", headers=headers, json={"buyer_id": stranger.id}
    )
    assert bad.status_code == 422
    ok = client.post(
        f"/api/v1/listings/{listing.id}/reserve", headers=headers, json={"buyer_id": buyer.id}
    )
    assert ok.status_code == 200
    assert ok.json()["status"] == "reserved"
    assert "listing_reserved" in {
        n.type for n in db.scalars(select(Notification).where(Notification.user_id == buyer.id))
    }
    res = client.post(f"/api/v1/listings/{listing.id}/unreserve", headers=headers)
    assert res.json()["status"] == "active"


# --- Notificaciones --------------------------------------------------------------------------


def test_price_drop_notifies_favoriters_once_a_day(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, fan = make_user(), make_user()
    listing = make_listing(seller, price=1000000)
    client.put(f"/api/v1/listings/{listing.id}/favorite", headers=auth_headers(fan))
    for price in (900000, 800000):
        client.patch(
            f"/api/v1/listings/{listing.id}", headers=auth_headers(seller), json={"price": price}
        )
    rows = db.scalars(
        select(Notification).where(
            Notification.user_id == fan.id, Notification.type == "price_drop"
        )
    ).all()
    assert len(rows) == 1
    assert "$ 1.000.000" in rows[0].data["body"]


def test_notifications_list_and_read(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer = make_user(), make_user()
    _start(client, buyer, make_listing(seller))
    headers = auth_headers(seller)
    page = client.get("/api/v1/notifications", headers=headers).json()
    assert page["unread"] == 1
    item = page["items"][0]
    assert item["title"].startswith("Mensaje de")
    assert item["link"].startswith("/mensajes/")
    assert (
        client.post(f"/api/v1/notifications/{item['id']}/read", headers=headers).status_code == 204
    )
    assert client.get("/api/v1/notifications", headers=headers).json()["unread"] == 0
    other = auth_headers(buyer)
    assert client.post(f"/api/v1/notifications/{item['id']}/read", headers=other).status_code == 404
    assert client.post("/api/v1/notifications/read-all", headers=headers).status_code == 204


# --- Tareas periódicas -----------------------------------------------------------------------


def test_listing_expiration_jobs(
    db: Session, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    soon = make_listing(seller)
    gone = make_listing(seller)
    soon.expires_at = utcnow() + timedelta(days=2)
    gone.expires_at = utcnow() - timedelta(minutes=5)
    db.commit()
    assert notify_expiring(db) == 1
    assert notify_expiring(db) == 0  # sin duplicar
    assert expire_listings(db) == 1
    db.expire_all()
    assert db.get(Listing, gone.id).status == S.expired  # type: ignore[union-attr]
    types = [
        n.type for n in db.scalars(select(Notification).where(Notification.user_id == seller.id))
    ]
    assert sorted(types) == ["listing_expired", "listing_expiring"]


def test_daily_cleanup_removes_stale_drafts(
    db: Session, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    stale = make_listing(seller, status=S.draft)
    fresh = make_listing(seller, status=S.draft)
    stale.updated_at = utcnow() - timedelta(days=40)
    db.commit()
    result = daily_cleanup(db)
    assert result["drafts"] == 1
    db.expire_all()
    assert db.get(Listing, stale.id) is None
    assert db.get(Listing, fresh.id) is not None
