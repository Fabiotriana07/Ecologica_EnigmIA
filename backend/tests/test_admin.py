"""Panel de la tienda: acceso, clientes, tarifas de envío, métricas, categorías y auditoría."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.moderation import AuditLog
from app.models.product import Product
from app.models.user import User
from tests.factories import DEFAULT_PASSWORD, auth_headers, category, city, create_address


@pytest.mark.parametrize(
    "path",
    [
        "/api/v1/admin/stats",
        "/api/v1/admin/orders",
        "/api/v1/admin/customers",
        "/api/v1/admin/shipping-rates",
        "/api/v1/admin/conversations",
        "/api/v1/admin/reviews",
        "/api/v1/admin/audit-logs",
    ],
)
def test_non_admin_forbidden(client: TestClient, customer: User, path: str) -> None:
    assert client.get(path, headers=auth_headers(customer)).status_code == 403


def test_suspend_customer_revokes_sessions(
    client: TestClient, admin: User, make_user: Callable[..., User]
) -> None:
    user = make_user(email="suspender@example.com")
    login = client.post(
        "/api/v1/auth/login", json={"email": "suspender@example.com", "password": DEFAULT_PASSWORD}
    )
    assert login.status_code == 200
    res = client.post(
        f"/api/v1/admin/customers/{user.id}/suspend",
        headers=auth_headers(admin),
        json={"reason": "Pagos sospechosos"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "suspended"
    assert client.get("/api/v1/users/me", headers=auth_headers(user)).status_code == 403
    assert client.post("/api/v1/auth/refresh").status_code == 401
    back = client.post(f"/api/v1/admin/customers/{user.id}/reactivate", headers=auth_headers(admin))
    assert back.json()["status"] == "active"
    found = client.get(
        "/api/v1/admin/customers", headers=auth_headers(admin), params={"q": "suspender"}
    ).json()
    assert [c["id"] for c in found["items"]] == [user.id]


def test_admin_cannot_suspend_or_demote_self(client: TestClient, admin: User) -> None:
    res = client.post(
        f"/api/v1/admin/customers/{admin.id}/suspend",
        headers=auth_headers(admin),
        json={"reason": "prueba"},
    )
    assert res.status_code == 409
    res = client.patch(
        f"/api/v1/admin/customers/{admin.id}/role",
        headers=auth_headers(admin),
        json={"role": "user"},
    )
    assert res.status_code == 409


def test_shipping_rates_crud(client: TestClient, db: Session, admin: User, customer: User) -> None:
    headers = auth_headers(admin)
    bogota = city(db, "Bogotá")
    created = client.put(
        "/api/v1/admin/shipping-rates",
        headers=headers,
        json={"city_id": bogota.id, "price": 12000, "days_min": 1, "days_max": 2},
    )
    assert created.status_code == 200, created.text
    rate_id = created.json()["id"]
    updated = client.put(
        "/api/v1/admin/shipping-rates",
        headers=headers,
        json={"city_id": bogota.id, "price": 9000, "days_min": 1, "days_max": 1},
    )
    assert updated.json()["id"] == rate_id
    assert updated.json()["price"] == 9000
    bad = client.put(
        "/api/v1/admin/shipping-rates",
        headers=headers,
        json={"city_id": bogota.id, "price": 9000, "days_min": 3, "days_max": 1},
    )
    assert bad.status_code == 422
    public = client.get("/api/v1/shipping/cities").json()
    assert [c["city"]["name"] for c in public] == ["Bogotá"]

    # Desactivar: la dirección del cliente queda sin envío.
    client.put(
        "/api/v1/admin/shipping-rates",
        headers=headers,
        json={"city_id": bogota.id, "price": 9000, "is_active": False},
    )
    create_address(db, customer, "Bogotá")
    addresses = client.get("/api/v1/me/addresses", headers=auth_headers(customer)).json()
    assert addresses[0]["shipping"] is None
    deleted = client.delete(f"/api/v1/admin/shipping-rates/{rate_id}", headers=headers)
    assert deleted.status_code == 204
    actions = set(db.scalars(select(AuditLog.action)))
    assert {"shipping.upsert", "shipping.delete"} <= actions


def test_stats_shape(client: TestClient, admin: User, make_product: Callable[..., Product]) -> None:
    make_product(stock=1)
    make_product(stock=0)
    stats = client.get("/api/v1/admin/stats", headers=auth_headers(admin)).json()
    assert stats["products_active"] == 2
    assert stats["out_of_stock"] == 1
    assert len(stats["revenue_per_day"]) == 30
    assert len(stats["low_stock"]) == 2
    assert set(stats["status_counts"]) >= {"pending_payment", "paid", "delivered"}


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
    assert ok.json()["products_count"] == 0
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
    audit = client.get(
        "/api/v1/admin/audit-logs", headers=headers, params={"entity_type": "category"}
    )
    assert {a["action"] for a in audit.json()["items"]} == {"category.create", "category.update"}
