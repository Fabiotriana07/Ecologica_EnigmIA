from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.listing import Listing, ListingStatus
from app.models.moderation import AuditLog
from app.models.notification import Notification
from app.models.user import User, UserRole, UserStatus
from tests.factories import DEFAULT_PASSWORD, auth_headers, category

S = ListingStatus


@pytest.fixture
def admin(make_user: Callable[..., User]) -> User:
    return make_user(role=UserRole.admin, email="admin-test@example.com")


def _report(client: TestClient, user: User, target_type: str, target_id: int, **extra: Any) -> Any:
    return client.post(
        "/api/v1/reports",
        headers=auth_headers(user),
        json={"target_type": target_type, "target_id": target_id, "reason": "fraud", **extra},
    )


# --- Reportes --------------------------------------------------------------------------------


def test_report_rules(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, reporter = make_user(), make_user()
    listing = make_listing(seller)
    assert _report(client, seller, "listing", listing.id).status_code == 409  # propio
    assert _report(client, reporter, "listing", 99999).status_code == 404
    ok = _report(client, reporter, "listing", listing.id, details="Pide pago por adelantado")
    assert ok.status_code == 201
    assert _report(client, reporter, "listing", listing.id).status_code == 409  # duplicado
    assert _report(client, reporter, "user", seller.id).status_code == 201
    assert _report(client, reporter, "user", reporter.id).status_code == 409


def test_cannot_report_message_from_others_conversation(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer, outsider = make_user(), make_user(), make_user()
    listing = make_listing(seller)
    conv = client.post(
        "/api/v1/conversations",
        headers=auth_headers(buyer),
        json={"listing_id": listing.id, "message": "Paga primero por Nequi"},
    ).json()
    msg_id = client.get(
        f"/api/v1/conversations/{conv['id']}/messages", headers=auth_headers(seller)
    ).json()[0]["id"]
    assert _report(client, outsider, "message", msg_id).status_code == 404
    assert _report(client, seller, "message", msg_id).status_code == 201


# --- Permisos --------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/admin/stats",
        "/api/v1/admin/reports",
        "/api/v1/admin/users",
        "/api/v1/admin/audit-logs",
    ],
)
def test_non_admin_forbidden(client: TestClient, make_user: Callable[..., User], path: str) -> None:
    assert client.get(path, headers=auth_headers(make_user())).status_code == 403
    assert client.get(path).status_code == 401


# --- Moderación ------------------------------------------------------------------------------


def test_resolve_report_hiding_listing(
    client: TestClient,
    db: Session,
    admin: User,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, r1, r2 = make_user(), make_user(), make_user()
    listing = make_listing(seller, title="Televisor robado barato 50 pulgadas")
    id1 = _report(client, r1, "listing", listing.id).json()["id"]
    _report(client, r2, "listing", listing.id)
    queue = client.get("/api/v1/admin/reports", headers=auth_headers(admin)).json()
    assert queue["total"] == 2
    assert queue["items"][0]["open_reports_on_target"] == 2
    assert queue["items"][0]["target"]["owner_id"] == seller.id

    res = client.patch(
        f"/api/v1/admin/reports/{id1}",
        headers=auth_headers(admin),
        json={"status": "resolved", "action": "hide_target", "resolution_note": "Artículo robado"},
    )
    assert res.status_code == 200, res.text
    # Sale de la búsqueda al instante
    assert listing.id not in [i["id"] for i in client.get("/api/v1/listings").json()["items"]]
    db.expire_all()
    stored = db.get(Listing, listing.id)
    assert stored is not None
    assert stored.status == S.hidden
    assert stored.status_before_hidden == S.active
    # Ambos reportes quedan cerrados y quienes reportaron reciben aviso
    assert client.get("/api/v1/admin/reports", headers=auth_headers(admin)).json()["total"] == 0
    notified = {
        n.user_id
        for n in db.scalars(select(Notification).where(Notification.type == "report_resolved"))
    }
    assert notified == {r1.id, r2.id}
    assert (
        db.scalar(
            select(Notification).where(
                Notification.user_id == seller.id, Notification.type == "listing_hidden"
            )
        )
        is not None
    )
    actions = [a.action for a in db.scalars(select(AuditLog))]
    assert "listing.hide" in actions
    assert "report.resolve" in actions

    # Restaurar vuelve al estado anterior
    res = client.post(f"/api/v1/admin/listings/{listing.id}/restore", headers=auth_headers(admin))
    assert res.json()["status"] == "active"


def test_suspend_from_report_revokes_sessions(
    client: TestClient,
    db: Session,
    admin: User,
    make_user: Callable[..., User],
) -> None:
    bad, reporter = make_user(email="malo@example.com"), make_user()
    client.post(
        "/api/v1/auth/login", json={"email": "malo@example.com", "password": DEFAULT_PASSWORD}
    )
    report_id = _report(client, reporter, "user", bad.id).json()["id"]
    res = client.patch(
        f"/api/v1/admin/reports/{report_id}",
        headers=auth_headers(admin),
        json={"status": "resolved", "action": "suspend_user", "resolution_note": "Estafas"},
    )
    assert res.status_code == 200
    db.expire_all()
    assert db.get(User, bad.id).status == UserStatus.suspended  # type: ignore[union-attr]
    assert client.post("/api/v1/auth/refresh").status_code in (401, 403)
    assert client.get("/api/v1/users/me", headers=auth_headers(bad)).status_code == 403
    res = client.post(f"/api/v1/admin/users/{bad.id}/reactivate", headers=auth_headers(admin))
    assert res.json()["status"] == "active"


def test_admin_cannot_suspend_or_demote_self(client: TestClient, admin: User) -> None:
    res = client.post(
        f"/api/v1/admin/users/{admin.id}/suspend",
        headers=auth_headers(admin),
        json={"reason": "prueba"},
    )
    assert res.status_code == 409
    res = client.patch(
        f"/api/v1/admin/users/{admin.id}/role", headers=auth_headers(admin), json={"role": "user"}
    )
    assert res.status_code == 409


def test_dismiss_report(
    client: TestClient,
    admin: User,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    listing = make_listing(make_user())
    report_id = _report(client, make_user(), "listing", listing.id).json()["id"]
    res = client.patch(
        f"/api/v1/admin/reports/{report_id}",
        headers=auth_headers(admin),
        json={"status": "dismissed"},
    )
    assert res.json()["status"] == "dismissed"
    again = client.patch(
        f"/api/v1/admin/reports/{report_id}",
        headers=auth_headers(admin),
        json={"status": "resolved"},
    )
    assert again.status_code == 409


# --- Categorías y métricas -------------------------------------------------------------------


def test_category_admin(client: TestClient, db: Session, admin: User) -> None:
    headers = auth_headers(admin)
    group = category(db, "cocina")
    bad = client.post(
        "/api/v1/admin/categories",
        headers=headers,
        json={
            "parent_id": group.id,
            "slug": "cafeteras-express",
            "name": "Cafeteras express",
            "attribute_schema": {"fields": [{"key": "tipo", "label": "Tipo", "type": "select"}]},
        },
    )
    assert bad.status_code == 422
    assert "attribute_schema" in bad.json()["error"]["fields"]
    ok = client.post(
        "/api/v1/admin/categories",
        headers=headers,
        json={
            "parent_id": group.id,
            "slug": "cafeteras-express",
            "name": "Cafeteras express",
            "icon": "coffee",
            "avg_weight_kg": 4,
            "attribute_schema": {
                "fields": [{"key": "bar", "label": "Presión", "type": "number", "unit": "bar"}]
            },
        },
    )
    assert ok.status_code == 201, ok.text
    cat_id = ok.json()["id"]
    dup = client.post(
        "/api/v1/admin/categories",
        headers=headers,
        json={"slug": "cafeteras-express", "name": "Otra"},
    )
    assert dup.status_code == 422
    res = client.patch(
        f"/api/v1/admin/categories/{cat_id}", headers=headers, json={"is_active": False}
    )
    assert res.json()["is_active"] is False
    slugs = [c["slug"] for g in client.get("/api/v1/categories").json() for c in g["children"]]
    assert "cafeteras-express" not in slugs


def test_stats(
    client: TestClient,
    admin: User,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    make_listing(make_user())
    body = client.get("/api/v1/admin/stats", headers=auth_headers(admin)).json()
    assert body["listings_active"] == 1
    assert len(body["listings_per_day"]) == 30
    assert body["listings_per_day"][-1]["count"] == 1
    assert body["active_by_category"][0] == {"category": "Televisores y video", "count": 1}


def test_hide_review_recalculates(
    client: TestClient,
    db: Session,
    admin: User,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    client.post(
        "/api/v1/conversations",
        headers=auth_headers(buyer),
        json={"listing_id": listing.id, "message": "Hola"},
    )
    sale = client.post(
        f"/api/v1/listings/{listing.id}/mark-sold",
        headers=auth_headers(seller),
        json={"buyer_id": buyer.id, "final_price": 500000},
    ).json()
    review = client.post(
        f"/api/v1/sales/{sale['id']}/reviews", headers=auth_headers(buyer), json={"rating": 1}
    ).json()
    assert client.get(f"/api/v1/users/{seller.id}").json()["rating_count"] == 1
    res = client.post(f"/api/v1/admin/reviews/{review['id']}/hide", headers=auth_headers(admin))
    assert res.json()["is_hidden"] is True
    assert client.get(f"/api/v1/users/{seller.id}").json()["rating_count"] == 0
    assert client.get(f"/api/v1/users/{seller.id}/reviews").json()["total"] == 0
