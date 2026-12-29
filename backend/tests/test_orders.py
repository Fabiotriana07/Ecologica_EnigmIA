"""Compra de punta a punta con el proveedor simulado: cotización, pedido, pago y posventa."""

from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.email.sender import OUTBOX
from app.models.notification import Notification
from app.models.product import Product, ProductStatus
from app.models.shop import Order, OrderStatus
from app.models.user import User
from app.services.orders import expire_unpaid_orders
from tests.factories import auth_headers, city, create_address, create_rate


@pytest.fixture(autouse=True)
def _clean_outbox() -> None:
    OUTBOX.clear()


@pytest.fixture
def shop(db: Session, customer: User) -> dict[str, Any]:
    create_rate(db, "Medellín", 15000)
    return {"address": create_address(db, customer), "headers": auth_headers(customer)}


def _order(client: TestClient, shop: dict[str, Any], *lines: tuple[int, int]) -> Any:
    return client.post(
        "/api/v1/orders",
        headers=shop["headers"],
        json={
            "items": [{"product_id": p, "quantity": q} for p, q in lines],
            "address_id": shop["address"].id,
        },
    )


def _pay(client: TestClient, created: dict[str, Any], outcome: str = "approved") -> Any:
    reference = created["checkout"]["params"]["reference"]
    return client.post(f"/api/v1/payments/simulated/{reference}", json={"outcome": outcome})


# --- Cotización -------------------------------------------------------------------------------


def test_quote_lines_totals_and_issues(
    client: TestClient, db: Session, make_product: Callable[..., Product]
) -> None:
    create_rate(db, "Bogotá", 12000)
    tv = make_product(price=500000, stock=3)
    last = make_product(price=100000, stock=1)
    gone = make_product(status=ProductStatus.archived)
    res = client.post(
        "/api/v1/checkout/quote",
        json={
            "items": [
                {"product_id": tv.id, "quantity": 1},
                {"product_id": tv.id, "quantity": 1},  # se suman
                {"product_id": last.id, "quantity": 2},
                {"product_id": gone.id, "quantity": 1},
            ],
            "city_id": city(db, "Bogotá").id,
        },
    ).json()
    lines = {line["product_id"]: line for line in res["lines"]}
    assert lines[tv.id]["quantity"] == 2
    assert lines[tv.id]["issue"] is None
    assert lines[last.id]["issue"] == "Solo quedan 1 unidades."
    assert lines[last.id]["max_quantity"] == 1
    assert lines[gone.id]["issue"] == "Este producto ya no está disponible."
    assert res["subtotal"] == 1_000_000
    assert res["shipping"]["price"] == 12000
    assert res["total"] == 1_012_000
    assert res["can_checkout"] is False

    no_city = client.post(
        "/api/v1/checkout/quote",
        json={"items": [{"product_id": tv.id, "quantity": 1}], "city_id": city(db, "Cali").id},
    ).json()
    assert no_city["shipping_available"] is False
    assert no_city["can_checkout"] is False


# --- Pedido y pago ----------------------------------------------------------------------------


def test_order_reserves_stock_and_pays(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    customer: User,
    admin: User,
    make_product: Callable[..., Product],
) -> None:
    product = make_product(price=600000, stock=2)
    res = _order(client, shop, (product.id, 2))
    assert res.status_code == 201, res.text
    created = res.json()
    order = created["order"]
    assert order["status"] == "pending_payment"
    assert order["total"] == 1_215_000
    assert order["address"]["city_name"] == "Medellín"
    assert order["can_pay"] is True
    assert created["checkout"]["provider"] == "simulated"
    assert created["checkout"]["params"]["reference"] == f"{order['code']}-1"
    db.refresh(product)
    assert product.stock == 0  # reservado

    paid = _pay(client, created)
    assert paid.status_code == 200, paid.text
    assert paid.json()["redirect_url"].endswith(
        f"/pedidos/{order['code']}/pago?id={paid.json()['transaction_id']}"
    )
    detail = client.get(f"/api/v1/orders/{order['code']}", headers=shop["headers"]).json()
    assert detail["status"] == "paid"
    assert detail["paid_at"]
    assert [e["type"] for e in detail["events"]] == ["created", "paid"]
    db.refresh(product)
    assert product.sold_count == 2
    assert {n.type for n in db.query(Notification).filter_by(user_id=customer.id)} == {"order_paid"}
    assert {n.type for n in db.query(Notification).filter_by(user_id=admin.id)} == {"new_order"}
    assert [e.subject for e in OUTBOX] == [f"Recibimos tu pago · {order['code']}"]
    # Pagar dos veces el mismo intento no se puede.
    assert _pay(client, created).status_code == 409


def test_cannot_oversell_last_unit(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    make_user: Callable[..., User],
    make_product: Callable[..., Product],
) -> None:
    product = make_product(stock=1)
    assert _order(client, shop, (product.id, 1)).status_code == 201
    other = make_user()
    other_shop = {"address": create_address(db, other), "headers": auth_headers(other)}
    second = _order(client, other_shop, (product.id, 1))
    assert second.status_code == 422
    assert f"items.{product.id}" in second.json()["error"]["fields"]


def test_order_validations(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    customer: User,
    make_user: Callable[..., User],
    make_product: Callable[..., Product],
) -> None:
    product = make_product(stock=50)
    too_many = _order(client, shop, (product.id, 11))
    assert too_many.status_code == 422
    stranger_address = create_address(db, make_user(), "Bogotá")
    res = client.post(
        "/api/v1/orders",
        headers=shop["headers"],
        json={
            "items": [{"product_id": product.id, "quantity": 1}],
            "address_id": stranger_address.id,
        },
    )
    assert res.status_code == 404
    cali = create_address(db, customer, "Cali")  # sin tarifa
    no_rate = client.post(
        "/api/v1/orders",
        headers=shop["headers"],
        json={"items": [{"product_id": product.id, "quantity": 1}], "address_id": cali.id},
    )
    assert no_rate.status_code == 422
    assert "address_id" in no_rate.json()["error"]["fields"]
    anonymous = client.post("/api/v1/orders", json={"items": [], "address_id": 1})
    assert anonymous.status_code == 401


def test_declined_payment_can_retry(
    client: TestClient, db: Session, shop: dict[str, Any], make_product: Callable[..., Product]
) -> None:
    product = make_product(stock=1)
    created = _order(client, shop, (product.id, 1)).json()
    code = created["order"]["code"]
    assert _pay(client, created, "declined").status_code == 200
    detail = client.get(f"/api/v1/orders/{code}", headers=shop["headers"]).json()
    assert detail["status"] == "pending_payment"
    assert detail["can_pay"] is True
    assert detail["payments"][0]["status"] == "declined"
    retry = client.post(f"/api/v1/orders/{code}/pay", headers=shop["headers"])
    assert retry.status_code == 200
    assert retry.json()["params"]["reference"] == f"{code}-2"
    assert _pay(client, {"checkout": retry.json()}).status_code == 200
    final = client.get(f"/api/v1/orders/{code}", headers=shop["headers"]).json()
    assert final["status"] == "paid"
    assert [p["status"] for p in final["payments"]] == [
        "declined",
        "approved",
    ]


def test_customer_cancel_and_privacy(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    make_user: Callable[..., User],
    make_product: Callable[..., Product],
) -> None:
    product = make_product(stock=1)
    code = _order(client, shop, (product.id, 1)).json()["order"]["code"]
    other = make_user()
    assert client.get(f"/api/v1/orders/{code}", headers=auth_headers(other)).status_code == 404
    cancelled = client.post(f"/api/v1/orders/{code}/cancel", headers=shop["headers"])
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    db.refresh(product)
    assert product.stock == 1
    again = client.post(f"/api/v1/orders/{code}/cancel", headers=shop["headers"])
    assert again.status_code == 409


def test_expiration_and_late_payment(
    client: TestClient, db: Session, shop: dict[str, Any], make_product: Callable[..., Product]
) -> None:
    product = make_product(stock=1)
    created = _order(client, shop, (product.id, 1)).json()
    code = created["order"]["code"]
    order = db.scalar(select(Order).where(Order.code == code))
    assert order is not None
    order.payment_expires_at = utcnow() - timedelta(minutes=1)
    db.commit()
    assert expire_unpaid_orders(db) == 1
    db.refresh(order)
    db.refresh(product)
    assert order.status == OrderStatus.cancelled
    assert product.stock == 1
    assert OUTBOX[-1].subject == f"Cancelamos tu pedido · {code}"

    # Llega el pago tarde y hay inventario: se reactiva.
    from app.models.shop import PaymentStatus
    from app.services import payments

    payments.apply_result(
        db, order.payments[0], status=PaymentStatus.approved, transaction_id="T-1", method="CARD"
    )
    db.refresh(order)
    db.refresh(product)
    assert order.status == OrderStatus.paid
    assert product.stock == 0
    assert not order.needs_review


def test_late_payment_without_stock_needs_review(
    client: TestClient, db: Session, shop: dict[str, Any], make_product: Callable[..., Product]
) -> None:
    from app.models.shop import PaymentStatus
    from app.services import orders, payments

    product = make_product(stock=1)
    code = _order(client, shop, (product.id, 1)).json()["order"]["code"]
    order = db.scalar(select(Order).where(Order.code == code))
    assert order is not None
    orders.cancel(db, order, "Prueba", actor=None)
    db.commit()
    product.stock = 0
    db.commit()
    payments.apply_result(
        db, order.payments[0], status=PaymentStatus.approved, transaction_id="T-2", method="PSE"
    )
    db.refresh(order)
    assert order.status == OrderStatus.cancelled
    assert order.needs_review is True


# --- Posventa ---------------------------------------------------------------------------------


def test_admin_fulfillment_tracking_and_reviews(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    customer: User,
    admin: User,
    make_product: Callable[..., Product],
) -> None:
    first = make_product(title="Nevera Haceb 300 litros", stock=2)
    second = make_product(title="Lavadora LG 18 kilos", stock=2)
    created = _order(client, shop, (first.id, 1), (second.id, 1)).json()
    code = created["order"]["code"]
    admin_headers = auth_headers(admin)
    # No se puede enviar sin pagar.
    assert (
        client.post(f"/api/v1/admin/orders/{code}/ship", headers=admin_headers, json={}).status_code
        == 409
    )
    _pay(client, created)
    assert (
        client.post(f"/api/v1/admin/orders/{code}/prepare", headers=admin_headers).status_code
        == 200
    )
    shipped = client.post(
        f"/api/v1/admin/orders/{code}/ship",
        headers=admin_headers,
        json={"carrier": "Servientrega", "tracking_number": "123456789"},
    )
    assert shipped.status_code == 200
    assert shipped.json()["tracking_number"] == "123456789"
    client.post(
        f"/api/v1/admin/orders/{code}/notes",
        headers=admin_headers,
        json={"note": "Cliente pidió llamar"},
    )

    # Reseñar antes de recibir: no.
    item_id = shipped.json()["items"][0]["id"]
    early = client.post(
        f"/api/v1/orders/{code}/items/{item_id}/review", headers=shop["headers"], json={"rating": 5}
    )
    assert early.status_code == 409

    delivered = client.post(f"/api/v1/admin/orders/{code}/deliver", headers=admin_headers)
    assert delivered.status_code == 200
    subjects = [e.subject for e in OUTBOX]
    assert subjects == [
        f"Recibimos tu pago · {code}",
        f"Tu pedido va en camino · {code}",
        f"Tu pedido fue entregado · {code}",
    ]
    customer_view = client.get(f"/api/v1/orders/{code}", headers=shop["headers"]).json()
    assert "Cliente pidió llamar" not in {e["message"] for e in customer_view["events"]}
    assert all(item["can_review"] for item in customer_view["items"])

    review = client.post(
        f"/api/v1/orders/{code}/items/{item_id}/review",
        headers=shop["headers"],
        json={"rating": 4, "comment": "Llegó perfecta"},
    )
    assert review.status_code == 201, review.text
    dup = client.post(
        f"/api/v1/orders/{code}/items/{item_id}/review", headers=shop["headers"], json={"rating": 5}
    )
    assert dup.status_code == 409
    db.refresh(first)
    assert first.rating_avg == 4.0
    assert first.rating_count == 1
    public = client.get(f"/api/v1/products/{first.id}/reviews").json()
    assert public["summary"]["count"] == 1
    assert public["items"][0]["author_name"] == "Carlos P."

    hidden = client.post(f"/api/v1/admin/reviews/{review.json()['id']}/hide", headers=admin_headers)
    assert hidden.status_code == 200
    db.refresh(first)
    assert first.rating_count == 0

    # Rastreo público: con el correo correcto sí; con otro, 404 sin pistas.
    email = customer.email
    tracked = client.post("/api/v1/orders/track", json={"code": code.lower(), "email": email})
    assert tracked.status_code == 200
    assert tracked.json()["status"] == "delivered"
    assert "address_line" not in tracked.text
    wrong = client.post("/api/v1/orders/track", json={"code": code, "email": "otro@example.com"})
    assert wrong.status_code == 404


def test_admin_cancel_paid_order_restocks_and_flags_refund(
    client: TestClient,
    db: Session,
    shop: dict[str, Any],
    admin: User,
    make_product: Callable[..., Product],
) -> None:
    product = make_product(stock=1)
    created = _order(client, shop, (product.id, 1)).json()
    _pay(client, created)
    code = created["order"]["code"]
    res = client.post(
        f"/api/v1/admin/orders/{code}/cancel",
        headers=auth_headers(admin),
        json={"reason": "Se dañó en bodega"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "cancelled"
    assert "refund_pending" in {e["type"] for e in res.json()["events"]}
    db.refresh(product)
    assert product.stock == 1
    listing = client.get(
        "/api/v1/admin/orders", headers=auth_headers(admin), params={"needs_review": True}
    )
    assert [o["code"] for o in listing.json()["items"]] == [code]


def test_addresses_crud_and_default(client: TestClient, db: Session, customer: User) -> None:
    headers = auth_headers(customer)
    create_rate(db, "Bogotá", 12000)
    payload = {
        "recipient_name": "Carlos Pérez",
        "phone": "300 123 4567",
        "city_id": city(db, "Bogotá").id,
        "address_line": "Cl. 85 # 15-20",
    }
    first = client.post("/api/v1/me/addresses", headers=headers, json=payload).json()
    assert first["is_default"] is True
    assert first["phone"] == "+573001234567"
    assert first["shipping"]["price"] == 12000
    second = client.post(
        "/api/v1/me/addresses",
        headers=headers,
        json=payload | {"city_id": city(db, "Cali").id, "is_default": True},
    ).json()
    assert second["shipping"] is None
    listed = client.get("/api/v1/me/addresses", headers=headers).json()
    assert [a["id"] for a in listed if a["is_default"]] == [second["id"]]
    assert client.delete(f"/api/v1/me/addresses/{second['id']}", headers=headers).status_code == 204
    remaining = client.get("/api/v1/me/addresses", headers=headers).json()
    assert len(remaining) == 1
    assert remaining[0]["is_default"] is True
    bad = client.post("/api/v1/me/addresses", headers=headers, json=payload | {"phone": "12"})
    assert bad.status_code == 422
