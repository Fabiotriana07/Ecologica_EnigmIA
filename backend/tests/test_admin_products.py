"""Panel: productos, fotos, publicación, inventario y auditoría."""

from collections.abc import Callable
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.moderation import AuditLog
from app.models.product import Product, ProductStatus
from app.models.user import User
from tests.factories import ATTRIBUTES, auth_headers, category, jpeg_bytes

URL = "/api/v1/admin/products"


def _upload(client: TestClient, headers: dict[str, str], product_id: int, data: bytes) -> dict:  # type: ignore[type-arg]
    res = client.post(
        f"{URL}/{product_id}/images",
        headers=headers,
        files={"file": ("foto.jpg", data, "image/jpeg")},
    )
    return {"status": res.status_code, "body": res.json()}


def test_only_admins(client: TestClient, customer: User) -> None:
    assert client.get(URL, headers=auth_headers(customer)).status_code == 403
    assert client.get(URL).status_code == 401
    res = client.post(URL, headers=auth_headers(customer), json={"category_id": 1})
    assert res.status_code == 403


def test_create_edit_publish_flow(client: TestClient, db: Session, admin: User) -> None:
    headers = auth_headers(admin)
    tv = category(db, "televisores")
    created = client.post(URL, headers=headers, json={"category_id": tv.id, "title": "Televisor"})
    assert created.status_code == 201, created.text
    product = created.json()
    assert product["status"] == "draft"
    assert {"images", "price", "description"} <= set(product["publish_issues"])

    # Publicar incompleto: 422 con lo que falta.
    res = client.post(f"{URL}/{product['id']}/publish", headers=headers)
    assert res.status_code == 422
    assert "images" in res.json()["error"]["fields"]

    patch = {
        "title": "Televisor Samsung 55 pulgadas 4K",
        "description": "Revisado en nuestro taller, funciona perfecto y trae su control remoto.",
        "condition": "good",
        "functional_status": "working",
        "price": 1_200_000,
        "compare_at_price": 1_500_000,
        "stock": 2,
        "sku": "TV-0001",
        "warranty_months": 6,
        "attributes": ATTRIBUTES["televisores"],
    }
    updated = client.patch(f"{URL}/{product['id']}", headers=headers, json=patch)
    assert updated.status_code == 200, updated.text
    assert set(updated.json()["publish_issues"]) == {"images"}
    upload = _upload(client, headers, product["id"], jpeg_bytes())
    assert upload["status"] == 201, upload["body"]

    published = client.post(f"{URL}/{product['id']}/publish", headers=headers)
    assert published.status_code == 200, published.text
    assert published.json()["status"] == "active"
    assert published.json()["published_at"]
    assert client.get(f"/api/v1/products/{product['id']}").status_code == 200

    actions = set(db.scalars(select(AuditLog.action).where(AuditLog.entity_id == product["id"])))
    assert {"product.create", "product.update", "product.publish"} <= actions


def test_validation_rules(
    client: TestClient, db: Session, admin: User, make_product: Callable[..., Product]
) -> None:
    headers = auth_headers(admin)
    product = make_product(sku="UNICO-1")
    other = make_product()
    dup = client.patch(f"{URL}/{other.id}", headers=headers, json={"sku": "UNICO-1"})
    assert dup.status_code == 422
    assert "sku" in dup.json()["error"]["fields"]
    # Precio "antes" debe ser mayor (el producto está activo: se valida al guardar).
    bad = client.patch(f"{URL}/{product.id}", headers=headers, json={"compare_at_price": 1000})
    assert bad.status_code == 422
    assert "compare_at_price" in bad.json()["error"]["fields"]
    # Un producto nuevo siempre funciona y no lleva falla.
    new = client.patch(
        f"{URL}/{product.id}",
        headers=headers,
        json={"condition": "new", "functional_status": "not_working"},
    )
    assert new.status_code == 200, new.text
    assert new.json()["functional_status"] == "working"
    year = client.patch(f"{URL}/{product.id}", headers=headers, json={"year": 2999})
    assert year.status_code == 422


def test_archive_and_stock(
    client: TestClient, admin: User, make_product: Callable[..., Product]
) -> None:
    headers = auth_headers(admin)
    product = make_product(is_featured=True)
    res = client.put(f"{URL}/{product.id}/stock", headers=headers, json={"stock": 0})
    assert res.json()["stock"] == 0
    listing = client.get(f"{URL}?low_stock=true", headers=headers).json()
    assert product.id in [p["id"] for p in listing["items"]]
    archived = client.post(f"{URL}/{product.id}/archive", headers=headers).json()
    assert archived["status"] == "archived"
    assert archived["is_featured"] is False
    assert client.get("/api/v1/products").json()["total"] == 0
    counts = client.get(URL, headers=headers).json()["counts"]
    assert counts["archived"] == 1
    again = client.post(f"{URL}/{product.id}/publish", headers=headers)
    assert again.status_code == 200
    assert again.json()["status"] == "active"


def test_images_rules(
    client: TestClient, db: Session, admin: User, make_product: Callable[..., Product]
) -> None:
    headers = auth_headers(admin)
    product = make_product(images=0, status=ProductStatus.draft)
    not_image = client.post(
        f"{URL}/{product.id}/images",
        headers=headers,
        files={"file": ("foto.jpg", b"no soy una imagen", "image/jpeg")},
    )
    assert not_image.status_code == 422

    first = _upload(client, headers, product.id, jpeg_bytes(exif_make="Canon"))
    second = _upload(client, headers, product.id, jpeg_bytes(width=1200, height=900))
    assert first["status"] == second["status"] == 201
    stored = Path(settings.media_dir) / f"{first['body']['lg'].removeprefix('/media/')}"
    with Image.open(stored) as img:
        assert img.format == "WEBP"
        assert not img.getexif()

    ids = [second["body"]["id"], first["body"]["id"]]
    order = client.put(f"{URL}/{product.id}/images/order", headers=headers, json={"image_ids": ids})
    assert [i["id"] for i in order.json()] == ids

    # Activo con una sola foto: no se puede quitar la última.
    client.delete(f"{URL}/{product.id}/images/{ids[0]}", headers=headers)
    db.expire_all()
    stored_product = db.get(Product, product.id)
    assert stored_product is not None
    stored_product.status = ProductStatus.active
    db.commit()
    last = client.delete(f"{URL}/{product.id}/images/{ids[1]}", headers=headers)
    assert last.status_code == 409
