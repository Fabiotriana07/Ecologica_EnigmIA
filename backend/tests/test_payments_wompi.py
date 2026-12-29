"""Integración con Wompi: firmas, checkout, eventos y consulta de transacciones."""

import hashlib
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.shop import Order, OrderStatus, Payment
from app.models.user import User
from app.services import payments
from tests.factories import auth_headers, create_address, create_product, create_rate

EVENTS_SECRET = "test_events_secreto"


def test_integrity_signature_matches_wompi_docs_example() -> None:
    # Ejemplo de docs.wompi.co (Colombia, Widget & Checkout Web).
    signature = payments.integrity_signature(
        "sk8-438k4-xmxm392-sn2m",
        2490000,
        "COP",
        "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6",
    )
    assert signature == "37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5"


def _event(
    reference: str, amount_cents: int, status: str = "APPROVED", tx_id: str = "T-1"
) -> dict[str, Any]:
    event: dict[str, Any] = {
        "event": "transaction.updated",
        "data": {
            "transaction": {
                "id": tx_id,
                "amount_in_cents": amount_cents,
                "reference": reference,
                "customer_email": "cliente@example.com",
                "currency": "COP",
                "payment_method_type": "NEQUI",
                "status": status,
            }
        },
        "environment": "test",
        "signature": {
            "properties": ["transaction.id", "transaction.status", "transaction.amount_in_cents"],
            "checksum": "",
        },
        "timestamp": 1530291411,
        "sent_at": "2018-07-20T16:45:05.000Z",
    }
    raw = f"{tx_id}{status}{amount_cents}{event['timestamp']}{EVENTS_SECRET}"
    # Wompi muestra el checksum en mayúsculas en su ejemplo: se compara sin distinguir.
    event["signature"]["checksum"] = hashlib.sha256(raw.encode()).hexdigest().upper()
    return event


@pytest.fixture
def wompi(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "payment_provider", "wompi")
    monkeypatch.setattr(settings, "wompi_public_key", "pub_test_llave")
    monkeypatch.setattr(settings, "wompi_private_key", "prv_test_llave")
    monkeypatch.setattr(settings, "wompi_integrity_secret", "test_integrity_secreto")
    monkeypatch.setattr(settings, "wompi_events_secret", EVENTS_SECRET)


@pytest.fixture
def created(client: TestClient, db: Session, customer: User, wompi: None) -> dict[str, Any]:
    create_rate(db, "Medellín", 15000)
    address = create_address(db, customer)
    product = create_product(db, price=485000, stock=1)
    res = client.post(
        "/api/v1/orders",
        headers=auth_headers(customer),
        json={"items": [{"product_id": product.id, "quantity": 1}], "address_id": address.id},
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_checkout_params_and_signature(created: dict[str, Any]) -> None:
    checkout = created["checkout"]
    params = checkout["params"]
    assert checkout["provider"] == "wompi"
    assert checkout["url"] == "https://checkout.wompi.co/p/"
    assert params["public-key"] == "pub_test_llave"
    assert params["currency"] == "COP"
    assert params["amount-in-cents"] == str(500000 * 100)
    assert params["redirect-url"].endswith(f"/pedidos/{created['order']['code']}/pago")
    assert params["customer-data:phone-number"] == "3001234567"
    assert params["expiration-time"].endswith("Z")
    assert "." in params["expiration-time"]
    expected = payments.integrity_signature(
        params["reference"], 50_000_000, "COP", "test_integrity_secreto", params["expiration-time"]
    )
    assert params["signature:integrity"] == expected
    url = payments.checkout_url(payments.CheckoutAction(**checkout))
    assert parse_qs(urlparse(url).query)["reference"] == [params["reference"]]


def test_webhook_applies_approval_once(
    client: TestClient, db: Session, created: dict[str, Any]
) -> None:
    reference = created["checkout"]["params"]["reference"]
    event = _event(reference, 50_000_000)
    for _ in range(2):  # Wompi puede reenviar el mismo evento
        res = client.post("/api/v1/payments/wompi/events", json=event)
        assert res.status_code == 200
    order = db.scalar(select(Order).where(Order.code == created["order"]["code"]))
    assert order is not None
    assert order.status == OrderStatus.paid
    assert [e.type for e in order.events].count("paid") == 1
    payment = db.scalar(select(Payment).where(Payment.reference == reference))
    assert payment is not None
    assert payment.payment_method == "NEQUI"


def test_webhook_rejects_bad_checksum(
    client: TestClient, db: Session, created: dict[str, Any]
) -> None:
    event = _event(created["checkout"]["params"]["reference"], 50_000_000)
    event["data"]["transaction"]["status"] = "APPROVED"
    event["signature"]["checksum"] = "0" * 64
    res = client.post("/api/v1/payments/wompi/events", json=event)
    assert res.status_code == 401
    header = client.post(
        "/api/v1/payments/wompi/events", json=event, headers={"X-Event-Checksum": "abc"}
    )
    assert header.status_code == 401
    order = db.scalar(select(Order).where(Order.code == created["order"]["code"]))
    assert order is not None
    assert order.status == OrderStatus.pending_payment


def test_webhook_amount_mismatch_is_not_applied(
    client: TestClient, db: Session, created: dict[str, Any]
) -> None:
    event = _event(created["checkout"]["params"]["reference"], 100)
    assert client.post("/api/v1/payments/wompi/events", json=event).status_code == 200
    order = db.scalar(select(Order).where(Order.code == created["order"]["code"]))
    assert order is not None
    assert order.status == OrderStatus.pending_payment
    assert order.needs_review is True


def test_unknown_reference_is_ignored(client: TestClient, wompi: None) -> None:
    res = client.post("/api/v1/payments/wompi/events", json=_event("EC-NOEXISTE-1", 100))
    assert res.status_code == 200


def test_sync_uses_private_api(
    client: TestClient,
    db: Session,
    customer: User,
    created: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reference = created["checkout"]["params"]["reference"]
    calls: list[str] = []

    def fake_fetch(transaction_id: str) -> dict[str, Any]:
        calls.append(transaction_id)
        return _event(reference, 50_000_000, "DECLINED", transaction_id)["data"]["transaction"]

    monkeypatch.setattr(payments, "fetch_wompi_transaction", fake_fetch)
    code = created["order"]["code"]
    res = client.post(
        f"/api/v1/orders/{code}/payments/sync",
        headers=auth_headers(customer),
        json={"transaction_id": "12-345"},
    )
    assert res.status_code == 200, res.text
    assert calls == ["12-345"]
    assert res.json()["status"] == "pending_payment"
    assert res.json()["can_pay"] is True
    assert res.json()["payments"][0]["status"] == "declined"

    def foreign(transaction_id: str) -> dict[str, Any]:
        return _event("EC-OTRO-1", 50_000_000, "APPROVED", transaction_id)["data"]["transaction"]

    monkeypatch.setattr(payments, "fetch_wompi_transaction", foreign)
    other = client.post(
        f"/api/v1/orders/{code}/payments/sync",
        headers=auth_headers(customer),
        json={"transaction_id": "99"},
    )
    assert other.status_code == 422


def test_simulated_endpoint_disabled_with_wompi(
    client: TestClient, created: dict[str, Any]
) -> None:
    reference = created["checkout"]["params"]["reference"]
    res = client.post(f"/api/v1/payments/simulated/{reference}", json={"outcome": "approved"})
    assert res.status_code == 404


def test_production_requires_wompi_keys() -> None:
    from pydantic import ValidationError

    from app.core.config import Settings

    with pytest.raises(ValidationError):
        Settings(env="production", secret_key="x" * 40, payment_provider="simulated")
    with pytest.raises(ValidationError):
        Settings(payment_provider="wompi", wompi_public_key="pub_test_x")
    ok = Settings(
        payment_provider="wompi",
        wompi_public_key="pub_prod_x",
        wompi_private_key="prv_prod_x",
        wompi_integrity_secret="prod_integrity_x",
        wompi_events_secret="prod_events_x",
    )
    assert ok.wompi_api_url == "https://production.wompi.co/v1"
