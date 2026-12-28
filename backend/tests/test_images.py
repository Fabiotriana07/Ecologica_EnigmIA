from collections.abc import Callable
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.config import settings
from app.models.listing import Listing, ListingStatus
from app.models.user import User
from tests.factories import auth_headers, jpeg_bytes


def _upload(client: TestClient, user: User, listing_id: int, data: bytes, name: str = "f.jpg"):
    return client.post(
        f"/api/v1/listings/{listing_id}/images",
        headers=auth_headers(user),
        files={"file": (name, data, "image/jpeg")},
    )


def test_upload_creates_webp_variants_without_exif(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=0)
    res = _upload(client, user, listing.id, jpeg_bytes(3000, 2000, exif_make="CamaraEspia"))
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["width"] == 1600
    assert body["height"] == 1067
    assert body["position"] == 0
    for size, max_side in (("sm", 400), ("md", 800), ("lg", 1600)):
        path = settings.media_dir / body[size].removeprefix("/media/")
        assert path.exists(), size
        with Image.open(path) as img:
            assert img.format == "WEBP"
            assert max(img.size) == max_side
            assert not img.getexif()
            assert "exif" not in img.info


def test_rejects_non_image_with_image_extension(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=0)
    res = _upload(client, user, listing.id, b"esto no es una foto" * 100, "virus.jpg")
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "UPLOAD_INVALID"


def test_rejects_unsupported_format(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=0)
    out = BytesIO()
    Image.new("RGB", (50, 50)).save(out, format="GIF")
    res = _upload(client, user, listing.id, out.getvalue(), "a.gif")
    assert res.status_code == 422


def test_rejects_too_large(
    client: TestClient,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "max_upload_mb", 1)
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=0)
    res = _upload(client, user, listing.id, b"0" * (1024 * 1024 + 10))
    assert res.status_code == 413
    assert res.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_png_with_transparency_is_flattened(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=0)
    out = BytesIO()
    Image.new("RGBA", (500, 400), (0, 0, 0, 0)).save(out, format="PNG")
    res = _upload(client, user, listing.id, out.getvalue(), "a.png")
    assert res.status_code == 201


def test_max_images(
    client: TestClient,
    make_user: Callable[..., User],
    make_listing: Callable[..., Listing],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "max_images_per_listing", 2)
    user = make_user()
    listing = make_listing(user, status=ListingStatus.draft, images=2)
    res = _upload(client, user, listing.id, jpeg_bytes(200, 200))
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "LIMIT_EXCEEDED"


def test_reorder_changes_cover(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    listing = make_listing(user, status=ListingStatus.active, images=3)
    ids = [img.id for img in listing.images]
    headers = auth_headers(user)
    res = client.put(
        f"/api/v1/listings/{listing.id}/images/order",
        headers=headers,
        json={"image_ids": [ids[2], ids[0], ids[1]]},
    )
    assert res.status_code == 200
    assert [i["id"] for i in res.json()] == [ids[2], ids[0], ids[1]]
    bad = client.put(
        f"/api/v1/listings/{listing.id}/images/order",
        headers=headers,
        json={"image_ids": [ids[0], ids[0]]},
    )
    assert bad.status_code == 422


def test_cannot_delete_last_image_of_visible_listing(
    client: TestClient, make_user: Callable[..., User], make_listing: Callable[..., Listing]
) -> None:
    user = make_user()
    headers = auth_headers(user)
    active = make_listing(user, status=ListingStatus.active, images=1)
    image_id = active.images[0].id
    res = client.delete(f"/api/v1/listings/{active.id}/images/{image_id}", headers=headers)
    assert res.status_code == 409
    draft = make_listing(user, status=ListingStatus.draft, images=2)
    first, second = (i.id for i in draft.images)
    res = client.delete(f"/api/v1/listings/{draft.id}/images/{first}", headers=headers)
    assert res.status_code == 204
    detail = client.get(f"/api/v1/me/listings/{draft.id}", headers=headers).json()
    assert [(i["id"], i["position"]) for i in detail["images"]] == [(second, 0)]


def test_avatar_upload_and_remove(client: TestClient, make_user: Callable[..., User]) -> None:
    user = make_user()
    headers = auth_headers(user)
    res = client.put(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("me.jpg", jpeg_bytes(900, 600), "image/jpeg")},
    )
    assert res.status_code == 200, res.text
    url = res.json()["avatar_url"]
    assert url.endswith("_lg.webp")
    path = settings.media_dir / url.removeprefix("/media/")
    with Image.open(path) as img:
        assert img.size == (256, 256)
    res = client.delete("/api/v1/users/me/avatar", headers=headers)
    assert res.json()["avatar_url"] is None
    assert not path.exists()
