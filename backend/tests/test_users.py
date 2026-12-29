from collections.abc import Callable

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.shop import Address, Order, OrderStatus
from app.models.user import User, UserStatus
from tests.factories import (
    DEFAULT_PASSWORD,
    auth_headers,
    create_address,
    create_product,
    create_rate,
)


def test_update_profile_normalizes_phone(
    client: TestClient, make_user: Callable[..., User]
) -> None:
    user = make_user()
    res = client.patch(
        "/api/v1/users/me",
        headers=auth_headers(user),
        json={"display_name": "  Anita  ", "phone": "300 123 4567"},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["display_name"] == "Anita"
    assert body["phone"] == "+573001234567"
    assert "bio" not in body
    assert "rating_avg" not in body


def test_update_profile_invalid_phone(client: TestClient, make_user: Callable[..., User]) -> None:
    user = make_user()
    res = client.patch("/api/v1/users/me", headers=auth_headers(user), json={"phone": "12"})
    assert res.status_code == 422
    assert "phone" in res.json()["error"]["fields"]


def test_delete_account_anonymizes_and_cancels_unpaid_orders(
    client: TestClient, db: Session, make_user: Callable[..., User]
) -> None:
    user = make_user(email="borrar@example.com", phone="+573001112233")
    create_rate(db)
    address = create_address(db, user)
    product = create_product(db, stock=2)
    order = client.post(
        "/api/v1/orders",
        headers=auth_headers(user),
        json={"items": [{"product_id": product.id, "quantity": 1}], "address_id": address.id},
    ).json()["order"]
    headers = auth_headers(user)
    bad = client.request("DELETE", "/api/v1/users/me", headers=headers, json={"password": "x"})
    assert bad.status_code == 422
    res = client.request(
        "DELETE", "/api/v1/users/me", headers=headers, json={"password": DEFAULT_PASSWORD}
    )
    assert res.status_code == 204
    db.expire_all()
    stored = db.get(User, user.id)
    assert stored is not None
    assert stored.status == UserStatus.deleted
    assert stored.email == f"deleted-{user.id}@invalid"
    assert stored.phone is None
    assert client.get("/api/v1/users/me", headers=headers).status_code == 401
    stored_order = db.scalar(select(Order).where(Order.code == order["code"]))
    assert stored_order is not None
    assert stored_order.status == OrderStatus.cancelled
    db.refresh(product)
    assert product.stock == 2  # el inventario reservado volvió
    assert db.scalar(select(Address).where(Address.user_id == user.id)) is None
    login = client.post(
        "/api/v1/auth/login", json={"email": "borrar@example.com", "password": DEFAULT_PASSWORD}
    )
    assert login.status_code == 401
