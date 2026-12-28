from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from app.services.search import build_fts_query
from tests.factories import auth_headers, city

S = ListingStatus


def _ids(res: Any) -> list[int]:
    assert res.status_code == 200, res.text
    return [i["id"] for i in res.json()["items"]]


def test_build_fts_query_is_safe() -> None:
    assert build_fts_query('televisión "samsung" -50*') == (
        '("televis"* OR "televisión"*) AND ("samsung"*) AND ("50"*)'
    )
    assert build_fts_query("lavadoras") == '("lavadora"*)'
    assert build_fts_query("televisores") == '("televis"* OR "televisor"*)'
    assert build_fts_query("tv") == '("televis"* OR "tv"*)'
    assert build_fts_query("   ") is None
    # Los operadores quedan entre comillas: se buscan como texto, no se interpretan.
    assert build_fts_query('" OR NEAR(') == '("or"*) AND ("near"*)'


@pytest.mark.parametrize(
    "q",
    ['"', "-", "*", "(", ")", "NEAR", "AND OR NOT", "😀", "   ", "a" * 100, "^col:x", "'; DROP"],
)
def test_weird_queries_never_500(client: TestClient, q: str) -> None:
    res = client.get("/api/v1/listings", params={"q": q})
    assert res.status_code in (200, 422)


def test_accent_and_plural_insensitive(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    tv = make_listing(seller, title="Televisión Samsung 50 pulgadas")
    washer = make_listing(
        seller,
        category_slug="lavadoras",
        title="Lavadora Whirlpool 20 kg",
        brand="Whirlpool",
    )
    assert _ids(client.get("/api/v1/listings", params={"q": "television samsung"})) == [tv.id]
    assert _ids(client.get("/api/v1/listings", params={"q": "lavadoras"})) == [washer.id]
    assert _ids(client.get("/api/v1/listings", params={"q": "TV"})) == [tv.id]
    assert _ids(client.get("/api/v1/listings", params={"q": "whirl"})) == [washer.id]


def test_only_active_and_active_sellers(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller, banned = make_user(), make_user()
    visible = make_listing(seller)
    for status in (S.draft, S.paused, S.reserved, S.sold, S.expired, S.hidden, S.deleted):
        make_listing(seller, status=status)
    hidden_by_ban = make_listing(banned)
    banned.status = UserStatus.suspended
    db.commit()
    ids = _ids(client.get("/api/v1/listings"))
    assert ids == [visible.id]
    assert hidden_by_ban.id not in ids


def test_filters_combined(
    client: TestClient,
    db: Session,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
) -> None:
    seller = make_user()
    bogota = city(db, "Bogotá")
    cheap = make_listing(seller, price=300000, condition="good", is_negotiable=True)
    pricey = make_listing(seller, price=2000000, condition="like_new")
    in_bogota = make_listing(seller, price=500000, condition="fair", city_id=bogota.id)
    washer = make_listing(seller, category_slug="lavadoras", price=400000)

    def q(**params: Any) -> set[int]:
        return set(_ids(client.get("/api/v1/listings", params=params)))

    assert q(price_min=350000, price_max=1000000) == {in_bogota.id, washer.id}
    assert q(condition="good,like_new") == {cheap.id, pricey.id, washer.id}
    assert q(city_id=bogota.id) == {in_bogota.id}
    assert q(department_id=bogota.department_id) == {in_bogota.id}
    assert q(category="televisores-y-video") == {cheap.id, pricey.id, in_bogota.id}
    assert q(category="lavadoras") == {washer.id}
    assert q(negotiable="true") == {cheap.id}
    assert q(brand="samsung") == {cheap.id, pricey.id, in_bogota.id, washer.id}
    assert q(delivery="seller_delivers") == set()
    assert q(delivery="pickup,seller_delivers") == {cheap.id, pricey.id, in_bogota.id, washer.id}


def test_invalid_enum_filter(client: TestClient) -> None:
    res = client.get("/api/v1/listings", params={"condition": "roto"})
    assert res.status_code == 422
    assert "condition" in res.json()["error"]["fields"]


def test_attribute_filters(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    small = make_listing(seller, attributes={"screen_size_in": 32, "smart_tv": False})
    big = make_listing(
        seller, attributes={"screen_size_in": 65, "smart_tv": True, "resolution": "4K"}
    )

    def q(**params: Any) -> list[int]:
        return _ids(client.get("/api/v1/listings", params={"category": "televisores", **params}))

    assert q(attr_screen_size_in_min=40) == [big.id]
    assert q(attr_screen_size_in_max=40) == [small.id]
    assert q(attr_smart_tv="true") == [big.id]
    assert q(attr_smart_tv="false") == [small.id]
    assert q(attr_resolution="4K|8K") == [big.id]


def test_attribute_filter_whitelist(client: TestClient) -> None:
    # Clave inexistente, no filtrable o sin categoría hoja → 422 (nunca llega al SQL)
    for params in (
        {"category": "televisores", "attr_color": "rojo"},
        {"category": "televisores", "attr_includes_remote": "true"},
        {"category": "televisores-y-video", "attr_smart_tv": "true"},
        {"attr_smart_tv": "true"},
        {"category": "televisores", "attr_screen_size_in_min": "mucho"},
        {"category": "televisores", "attr_x') OR 1=1 --": "1"},
    ):
        res = client.get("/api/v1/listings", params=params)
        assert res.status_code == 422, params


def test_sorting_and_stable_pagination(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    listings = [make_listing(seller, price=100000 * (i + 1)) for i in range(5)]
    asc = _ids(client.get("/api/v1/listings", params={"sort": "price_asc"}))
    assert asc == [li.id for li in listings]
    desc = _ids(client.get("/api/v1/listings", params={"sort": "price_desc"}))
    assert desc == list(reversed(asc))
    page1 = client.get("/api/v1/listings", params={"page_size": 2, "page": 1}).json()
    page3 = client.get("/api/v1/listings", params={"page_size": 2, "page": 3}).json()
    assert page1["total"] == 5
    assert page1["pages"] == 3
    assert len(page3["items"]) == 1
    seen = (
        _ids(client.get("/api/v1/listings", params={"page_size": 2, "page": 1}))
        + _ids(client.get("/api/v1/listings", params={"page_size": 2, "page": 2}))
        + [i["id"] for i in page3["items"]]
    )
    assert sorted(seen) == sorted(li.id for li in listings)


def test_relevance_ranks_title_matches_first(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    in_description = make_listing(
        seller,
        title="Televisor LG 43 pulgadas usado",
        description="Funciona bien. Lo cambio por uno marca samsung más grande para la sala.",
        brand="LG",
    )
    in_title = make_listing(seller, title="Televisor Samsung Crystal 55 pulgadas")
    ids = _ids(client.get("/api/v1/listings", params={"q": "samsung", "sort": "relevance"}))
    assert ids[0] == in_title.id
    assert in_description.id in ids


# --- Detalle ---------------------------------------------------------------------------------


def test_detail_public_and_views(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller, buyer = make_user(), make_user()
    listing = make_listing(seller)
    res = client.get(f"/api/v1/listings/{listing.id}")
    assert res.status_code == 200
    body = res.json()
    assert body["seller"]["id"] == seller.id
    assert "email" not in body["seller"]
    assert "phone" not in str(body)
    assert body["permissions"]["can_contact"] is True
    assert body["attributes"][0]["display"] == "50 pulgadas"
    assert body["views_count"] == 1
    # La misma persona el mismo día no suma otra vista
    assert client.get(f"/api/v1/listings/{listing.id}").json()["views_count"] == 1
    # Otra persona sí
    res = client.get(f"/api/v1/listings/{listing.id}", headers=auth_headers(buyer))
    assert res.json()["views_count"] == 2
    # El dueño no cuenta
    res = client.get(f"/api/v1/listings/{listing.id}", headers=auth_headers(seller))
    assert res.json()["views_count"] == 2
    assert res.json()["is_owner"] is True
    assert res.json()["permissions"]["can_edit"] is True


@pytest.mark.parametrize(
    ("status", "public_code"),
    [
        (S.draft, 404),
        (S.paused, 404),
        (S.expired, 404),
        (S.hidden, 404),
        (S.deleted, 404),
        (S.reserved, 200),
        (S.sold, 200),
    ],
)
def test_detail_visibility(
    client: TestClient,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
    status: ListingStatus,
    public_code: int,
) -> None:
    seller = make_user()
    listing = make_listing(seller, status=status)
    assert client.get(f"/api/v1/listings/{listing.id}").status_code == public_code
    owner_code = 404 if status == S.deleted else 200
    res = client.get(f"/api/v1/listings/{listing.id}", headers=auth_headers(seller))
    assert res.status_code == owner_code


def test_sold_listing_cannot_be_contacted(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    listing = make_listing(make_user(), status=S.sold)
    perms = client.get(f"/api/v1/listings/{listing.id}").json()["permissions"]
    assert perms["can_contact"] is False
    assert perms["can_offer"] is False


def test_whatsapp_only_for_logged_in(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user(phone="+573001234567", show_whatsapp=True)
    listing = make_listing(seller)
    assert client.get(f"/api/v1/listings/{listing.id}").json()["whatsapp_url"] is None
    res = client.get(f"/api/v1/listings/{listing.id}", headers=auth_headers(make_user()))
    url = res.json()["whatsapp_url"]
    assert url.startswith("https://wa.me/573001234567?text=")


def test_similar(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    seller = make_user()
    base = make_listing(seller, price=1000000)
    close = make_listing(seller, price=1100000)
    make_listing(seller, price=5000000)  # muy caro
    make_listing(seller, category_slug="lavadoras", price=1000000)  # otra categoría
    ids = [i["id"] for i in client.get(f"/api/v1/listings/{base.id}/similar").json()]
    assert ids == [close.id]


def test_impact_stats(client: TestClient) -> None:
    res = client.get("/api/v1/stats/impact")
    assert res.status_code == 200
    assert set(res.json()) == {"items_reused", "kg_reused", "active_listings"}
