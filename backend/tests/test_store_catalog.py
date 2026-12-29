"""Catálogo público: búsqueda, filtros, ficha, comparador y favoritos."""

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.notification import Notification
from app.models.product import Product, ProductStatus
from app.models.user import User
from app.services.search import build_fts_query
from tests.factories import auth_headers

URL = "/api/v1/products"


def _ids(res) -> list[int]:  # type: ignore[no-untyped-def]
    assert res.status_code == 200, res.text
    return [item["id"] for item in res.json()["items"]]


def test_build_fts_query_is_safe() -> None:
    assert build_fts_query(None) is None
    assert build_fts_query('  "  ') is None
    query = build_fts_query('nevera "samsung" -usada NEAR(x) *')
    assert query is not None
    assert '"nevera"*' in query
    assert "NEAR" not in query.split('"')[0]
    assert build_fts_query("TV") == '("televis"* OR "tv"*)'


@pytest.mark.parametrize(
    "q", ['"', "-", "*", "(", "NEAR", "🔥🔥", "   ", "a" * 100, "') OR 1=1 --"]
)
def test_weird_queries_never_500(client: TestClient, q: str) -> None:
    res = client.get(URL, params={"q": q})
    assert res.status_code in {200, 422}


def test_accent_plural_and_synonyms(
    client: TestClient, make_product: Callable[..., Product]
) -> None:
    tv = make_product(title="Televisión Samsung 50 pulgadas")
    washer = make_product(
        category_slug="lavadoras", title="Lavadora Whirlpool 18 kg", brand="Whirlpool"
    )
    assert _ids(client.get(URL, params={"q": "television samsung"})) == [tv.id]
    assert _ids(client.get(URL, params={"q": "lavadoras"})) == [washer.id]
    assert _ids(client.get(URL, params={"q": "TV"})) == [tv.id]
    assert _ids(client.get(URL, params={"q": "whirl"})) == [washer.id]


def test_only_active_products_and_sold_out_last(
    client: TestClient, make_product: Callable[..., Product]
) -> None:
    sold_out = make_product(title="Nevera agotada de prueba", stock=0)
    available = make_product(title="Nevera disponible de prueba", stock=2)
    make_product(title="Borrador que no se ve", status=ProductStatus.draft)
    make_product(title="Archivado que no se ve", status=ProductStatus.archived)
    ids = _ids(client.get(URL, params={"sort": "recent"}))
    assert ids == [available.id, sold_out.id]
    body = client.get(URL).json()["items"]
    assert {i["id"]: i["in_stock"] for i in body} == {available.id: True, sold_out.id: False}
    assert _ids(client.get(URL, params={"in_stock": "true"})) == [available.id]


def test_filters_combined(client: TestClient, make_product: Callable[..., Product]) -> None:
    cheap = make_product(price=300000, condition="good", warranty_months=0)
    new = make_product(price=2000000, condition="new", brand="LG")
    washer = make_product(category_slug="lavadoras", price=400000, condition="fair")

    def q(**params: str | int) -> set[int]:
        return set(_ids(client.get(URL, params=params)))

    assert q(price_min=350000) == {new.id, washer.id}
    assert q(price_max=450000) == {cheap.id, washer.id}
    assert q(condition="new") == {new.id}
    assert q(condition="good,fair") == {cheap.id, washer.id}
    assert q(brand="lg") == {new.id}
    assert q(with_warranty="true") == {new.id, washer.id}
    assert q(category="lavado-y-secado") == {washer.id}
    assert client.get(URL, params={"condition": "roto"}).status_code == 422


def test_attribute_filters_and_whitelist(
    client: TestClient, make_product: Callable[..., Product]
) -> None:
    small = make_product(attributes={"screen_size_in": 32, "smart_tv": False})
    big = make_product(attributes={"screen_size_in": 65, "smart_tv": True, "resolution": "4K"})

    def q(**params: str) -> list[int]:
        return _ids(client.get(URL, params={"category": "televisores", **params}))

    assert q(attr_screen_size_in_min="50") == [big.id]
    assert q(attr_smart_tv="false") == [small.id]
    assert q(attr_resolution="4K|8K") == [big.id]
    bad = client.get(URL, params={"category": "televisores", "attr_panel_secret": "x"})
    assert bad.status_code == 422
    no_category = client.get(URL, params={"attr_screen_size_in": "50"})
    assert no_category.status_code == 422


def test_sorting_and_pagination(client: TestClient, make_product: Callable[..., Product]) -> None:
    products = [make_product(price=100000 * (i + 1)) for i in range(5)]
    asc = _ids(client.get(URL, params={"sort": "price_asc"}))
    assert asc == [p.id for p in products]
    desc = _ids(client.get(URL, params={"sort": "price_desc"}))
    assert desc == list(reversed(asc))
    first = client.get(URL, params={"page_size": 2, "page": 1}).json()
    assert first["total"] == 5
    assert first["pages"] == 3
    assert len(first["items"]) == 2
    both = _ids(client.get(URL, params={"page_size": 2, "page": 1})) + _ids(
        client.get(URL, params={"page_size": 2, "page": 2})
    )
    assert len(set(both)) == 4


def test_detail_views_and_visibility(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_product: Callable[..., Product],
    admin: User,
) -> None:
    product = make_product(stock=25)
    res = client.get(f"{URL}/{product.id}")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["max_quantity"] == 10  # tope por pedido
    assert "seller" not in body
    assert "city" not in body
    assert {a["key"] for a in body["attributes"]} >= {"screen_size_in", "smart_tv"}
    assert body["breadcrumbs"][-1]["slug"] == "televisores"
    # La misma persona el mismo día cuenta una sola vez; el equipo no cuenta.
    client.get(f"{URL}/{product.id}")
    client.get(f"{URL}/{product.id}", headers=auth_headers(admin))
    db.refresh(product)
    assert product.views_count == 1

    draft = make_product(status=ProductStatus.draft)
    assert client.get(f"{URL}/{draft.id}").status_code == 404
    assert client.get(f"{URL}/{draft.id}", headers=auth_headers(admin)).status_code == 200
    archived = make_product(status=ProductStatus.archived)
    archived_body = client.get(f"{URL}/{archived.id}").json()
    assert archived_body["in_stock"] is False
    assert archived_body["max_quantity"] == 0


def test_similar_and_compare(client: TestClient, make_product: Callable[..., Product]) -> None:
    base = make_product(price=800000)
    close = make_product(price=820000)
    far = make_product(price=2_500_000)
    other = make_product(category_slug="lavadoras")
    draft = make_product(status=ProductStatus.draft)
    similar = [p["id"] for p in client.get(f"{URL}/{base.id}/similar").json()]
    assert similar[0] == close.id
    assert far.id in similar
    assert other.id not in similar
    compared = client.get(f"{URL}/compare", params={"ids": f"{far.id},{draft.id},{base.id},x"})
    assert [p["id"] for p in compared.json()] == [far.id, base.id]


def test_favorites_and_alerts(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_product: Callable[..., Product],
    admin: User,
) -> None:
    customer = make_user()
    headers = auth_headers(customer)
    product = make_product(price=900000, stock=0)
    for _ in range(2):  # idempotente
        assert client.put(f"{URL}/{product.id}/favorite", headers=headers).status_code == 204
    mine = client.get("/api/v1/me/favorites", headers=headers).json()
    assert [i["id"] for i in mine["items"]] == [product.id]
    assert mine["items"][0]["is_favorite"] is True
    db.refresh(product)
    assert product.favorites_count == 1

    admin_headers = auth_headers(admin)
    client.patch(
        f"/api/v1/admin/products/{product.id}", headers=admin_headers, json={"price": 800000}
    )
    client.put(
        f"/api/v1/admin/products/{product.id}/stock", headers=admin_headers, json={"stock": 2}
    )
    types = {n.type for n in db.query(Notification).filter_by(user_id=customer.id)}
    assert types == {"price_drop", "back_in_stock"}

    assert client.delete(f"{URL}/{product.id}/favorite", headers=headers).status_code == 204
    assert client.get("/api/v1/me/favorites", headers=headers).json()["total"] == 0
