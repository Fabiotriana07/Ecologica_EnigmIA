"""Banners del inicio, boletín de ofertas y filtro de productos en oferta."""

from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.marketing import Banner, NewsletterSubscriber
from app.models.moderation import AuditLog
from app.models.user import User
from tests.factories import auth_headers, create_product, jpeg_bytes

URL = "/api/v1/admin/banners"
BANNER = {
    "title": "Ofertas de temporada",
    "subtitle": "Neveras y lavadoras con descuento.",
    "cta_label": "Ver ofertas",
    "link_url": "/ofertas",
}


def _create(client: TestClient, headers: dict[str, str], **extra: object) -> dict:  # type: ignore[type-arg]
    res = client.post(URL, headers=headers, json=BANNER | extra)
    assert res.status_code == 201, res.text
    return res.json()  # type: ignore[no-any-return]


def _upload(client: TestClient, headers: dict[str, str], banner_id: int, data: bytes) -> int:
    res = client.post(
        f"{URL}/{banner_id}/image",
        headers=headers,
        files={"file": ("banner.jpg", data, "image/jpeg")},
    )
    return res.status_code


def test_only_admins_manage_banners(client: TestClient, customer: User) -> None:
    assert client.get(URL).status_code == 401
    assert client.get(URL, headers=auth_headers(customer)).status_code == 403
    assert client.post(URL, headers=auth_headers(customer), json=BANNER).status_code == 403


def test_banner_lifecycle(client: TestClient, db: Session, admin: User) -> None:
    headers = auth_headers(admin)
    banner = _create(client, headers)
    assert banner["status"] == "no_image"
    assert client.get("/api/v1/banners").json() == []

    # No se puede activar sin imagen.
    res = client.put(f"{URL}/{banner['id']}", headers=headers, json=BANNER | {"is_active": True})
    assert res.status_code == 422
    assert "is_active" in res.json()["error"]["fields"]

    # Imagen vertical o pequeña: rechazada. Horizontal grande: se guarda en dos tamaños.
    assert _upload(client, headers, banner["id"], jpeg_bytes(600, 900)) == 422
    assert _upload(client, headers, banner["id"], jpeg_bytes(2400, 800)) == 200
    res = client.put(f"{URL}/{banner['id']}", headers=headers, json=BANNER | {"is_active": True})
    assert res.status_code == 200, res.text
    updated = res.json()
    assert updated["status"] == "live"
    assert updated["image"]["width"] == 1920
    assert updated["image"]["lg"].endswith("_lg.webp")

    public = client.get("/api/v1/banners").json()
    assert [b["id"] for b in public] == [banner["id"]]
    assert public[0]["link_url"] == "/ofertas"
    assert "is_active" not in public[0]

    actions = set(db.scalars(select(AuditLog.action).where(AuditLog.entity_type == "banner")))
    assert {"banner.create", "banner.image", "banner.update"} <= actions

    assert client.delete(f"{URL}/{banner['id']}", headers=headers).status_code == 204
    assert client.get("/api/v1/banners").json() == []


def test_banner_dates_and_order(client: TestClient, db: Session, admin: User) -> None:
    now = utcnow()
    specs = [
        ("Programado", 0, now + timedelta(days=2), None),
        ("Vencido", 0, None, now - timedelta(hours=1)),
        ("Segundo", 5, None, None),
        ("Primero", 1, now - timedelta(days=1), now + timedelta(days=1)),
    ]
    for title, order, starts, ends in specs:
        db.add(
            Banner(
                title=title,
                sort_order=order,
                is_active=True,
                starts_at=starts,
                ends_at=ends,
                image_key=f"banners/x/{title}",
                image_width=1920,
                image_height=640,
            )
        )
    db.add(Banner(title="Inactivo", is_active=False, image_key="banners/x/i"))
    db.commit()
    assert [b["title"] for b in client.get("/api/v1/banners").json()] == ["Primero", "Segundo"]

    statuses = {
        b["title"]: b["status"] for b in client.get(URL, headers=auth_headers(admin)).json()
    }
    assert statuses == {
        "Programado": "scheduled",
        "Vencido": "expired",
        "Segundo": "live",
        "Primero": "live",
        "Inactivo": "inactive",
    }


def test_banner_validation(client: TestClient, admin: User) -> None:
    headers = auth_headers(admin)
    bad_links = ["javascript:alert(1)", "http://inseguro.com", "//otro-sitio.com", "ofertas"]
    for link in bad_links:
        res = client.post(URL, headers=headers, json=BANNER | {"link_url": link})
        assert res.status_code == 422, link
    res = client.post(URL, headers=headers, json=BANNER | {"link_url": None})
    assert res.status_code == 422
    assert "link_url" in res.json()["error"]["fields"]
    res = client.post(
        URL,
        headers=headers,
        json=BANNER | {"starts_at": "2027-01-10T00:00:00Z", "ends_at": "2027-01-05T00:00:00Z"},
    )
    assert res.status_code == 422
    assert "ends_at" in res.json()["error"]["fields"]
    # Fechas sin zona horaria: rechazadas (no se adivina la zona).
    res = client.post(URL, headers=headers, json=BANNER | {"starts_at": "2027-01-10T00:00:00"})
    assert res.status_code == 422
    assert (
        client.post(
            URL, headers=headers, json=BANNER | {"link_url": "https://wa.me/573001234567"}
        ).status_code
        == 201
    )


def test_newsletter_subscribe(client: TestClient, db: Session, admin: User) -> None:
    url = "/api/v1/newsletter"
    assert client.post(url, json={"email": "Ana@Correo.com", "consent": False}).status_code == 422
    assert client.post(url, json={"email": "no-es-correo", "consent": True}).status_code == 422
    first = client.post(url, json={"email": "Ana@Correo.com", "consent": True})
    again = client.post(url, json={"email": "ana@correo.com", "consent": True})
    assert first.status_code == again.status_code == 200
    # Mismo mensaje para no revelar si el correo ya estaba.
    assert first.json() == again.json()
    emails = list(db.scalars(select(NewsletterSubscriber.email)))
    assert emails == ["ana@correo.com"]

    headers = auth_headers(admin)
    page = client.get("/api/v1/admin/newsletter", headers=headers).json()
    assert page["total"] == 1
    csv = client.get("/api/v1/admin/newsletter.csv", headers=headers)
    assert csv.status_code == 200
    assert csv.headers["content-type"].startswith("text/csv")
    assert "ana@correo.com" in csv.text
    subscriber_id = page["items"][0]["id"]
    res = client.delete(f"/api/v1/admin/newsletter/{subscriber_id}", headers=headers)
    assert res.status_code == 204
    assert client.get("/api/v1/admin/newsletter", headers=headers).json()["total"] == 0


def test_on_sale_filter_and_discount_sort(client: TestClient, db: Session) -> None:
    create_product(db, title="Nevera sin descuento grande", price=900_000)
    create_product(
        db, title="Lavadora con poco descuento", price=900_000, compare_at_price=1_000_000
    )
    create_product(
        db, title="Televisor con mucho descuento", price=600_000, compare_at_price=1_000_000
    )
    res = client.get("/api/v1/products", params={"on_sale": True, "sort": "discount"})
    assert res.status_code == 200
    titles = [p["title"] for p in res.json()["items"]]
    assert titles == ["Televisor con mucho descuento", "Lavadora con poco descuento"]
