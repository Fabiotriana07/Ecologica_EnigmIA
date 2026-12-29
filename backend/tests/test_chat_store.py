"""Chat entre clientes y el equipo de la tienda."""

from collections.abc import Callable

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.product import Product
from app.models.user import User
from tests.factories import auth_headers

URL = "/api/v1/conversations"


def test_customer_asks_and_staff_replies(
    client: TestClient,
    db: Session,
    customer: User,
    admin: User,
    make_product: Callable[..., Product],
) -> None:
    product = make_product(title="Nevera Samsung 300 litros")
    headers, staff = auth_headers(customer), auth_headers(admin)
    started = client.post(
        URL, headers=headers, json={"product_id": product.id, "message": "¿Tiene garantía?"}
    )
    assert started.status_code == 201, started.text
    conv = started.json()
    assert conv["subject"] == "Nevera Samsung 300 litros"
    assert conv["product"]["id"] == product.id
    assert {n.type for n in db.query(Notification).filter_by(user_id=admin.id)} == {
        "customer_message"
    }

    inbox = client.get("/api/v1/admin/conversations", headers=staff, params={"unread": True})
    assert [c["id"] for c in inbox.json()["items"]] == [conv["id"]]
    assert inbox.json()["items"][0]["customer"]["email"] == customer.email
    assert client.get("/api/v1/me/counters", headers=staff).json()["unread_messages"] == 1

    reply = client.post(
        f"/api/v1/admin/conversations/{conv['id']}/messages",
        headers=staff,
        json={"body": "Sí, 6 meses."},
    )
    assert reply.status_code == 201
    assert reply.json()["from_staff"] is True
    assert client.get("/api/v1/me/counters", headers=staff).json()["unread_messages"] == 0
    assert client.get("/api/v1/me/counters", headers=headers).json()["unread_messages"] == 1

    messages = client.get(f"{URL}/{conv['id']}/messages", headers=headers).json()
    assert [(m["body"], m["is_mine"], m["author_name"]) for m in messages] == [
        ("¿Tiene garantía?", True, customer.display_name),
        ("Sí, 6 meses.", False, "Equipo de la tienda"),
    ]
    after = client.get(
        f"{URL}/{conv['id']}/messages", headers=headers, params={"after_id": messages[0]["id"]}
    ).json()
    assert [m["body"] for m in after] == ["Sí, 6 meses."]
    assert client.post(f"{URL}/{conv['id']}/read", headers=headers).status_code == 204
    assert client.get("/api/v1/me/counters", headers=headers).json()["unread_messages"] == 0


def test_privacy_order_scope_and_reopen(
    client: TestClient,
    customer: User,
    admin: User,
    make_user: Callable[..., User],
) -> None:
    headers = auth_headers(customer)
    conv = client.post(URL, headers=headers, json={"message": "Hola, una consulta."}).json()
    assert conv["subject"] == "Consulta general"
    other = auth_headers(make_user())
    assert client.get(f"{URL}/{conv['id']}/messages", headers=other).status_code == 404
    assert (
        client.post(
            URL, headers=other, json={"order_code": "EC-NOESMIO", "message": "¿Y mi pedido?"}
        ).status_code
        == 404
    )

    closed = client.post(
        f"/api/v1/admin/conversations/{conv['id']}/status",
        headers=auth_headers(admin),
        params={"value": "closed"},
    )
    assert closed.json()["status"] == "closed"
    client.post(f"{URL}/{conv['id']}/messages", headers=headers, json={"body": "Otra cosa"})
    assert client.get(f"{URL}/{conv['id']}", headers=headers).json()["status"] == "open"
