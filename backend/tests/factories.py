"""Factories y helpers de pruebas (se amplían en cada fase)."""

import itertools
from collections.abc import Callable
from datetime import timedelta
from io import BytesIO
from typing import Any

import pytest
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.security import create_access_token, hash_password
from app.models.catalog import Category, City
from app.models.listing import (
    Condition,
    FunctionalStatus,
    Listing,
    ListingImage,
    ListingStatus,
)
from app.models.user import User, UserRole, UserStatus

DEFAULT_PASSWORD = "Clave12345"
_counter = itertools.count(1)
# Un solo hash para todas las pruebas: Argon2 es lento a propósito.
_DEFAULT_HASH = hash_password(DEFAULT_PASSWORD)


def create_user(
    db: Session,
    *,
    email: str | None = None,
    password: str | None = None,
    full_name: str = "Ana Gómez",
    display_name: str | None = None,
    verified: bool = True,
    role: UserRole = UserRole.user,
    status: UserStatus = UserStatus.active,
    **extra: Any,
) -> User:
    n = next(_counter)
    user = User(
        email=email or f"usuario{n}@example.com",
        password_hash=hash_password(password) if password else _DEFAULT_HASH,
        full_name=full_name,
        display_name=display_name or full_name.split()[0],
        role=role,
        status=status,
        email_verified_at=utcnow() if verified else None,
        **extra,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


def category(db: Session, slug: str) -> Category:
    cat = db.scalar(select(Category).where(Category.slug == slug))
    assert cat is not None, slug
    return cat


def city(db: Session, name: str = "Medellín") -> City:
    found = db.scalar(select(City).where(City.name == name))
    assert found is not None, name
    return found


def ready_fields(db: Session, category_slug: str = "televisores") -> dict[str, Any]:
    """Campos válidos para publicar en la categoría dada."""
    attributes: dict[str, dict[str, Any]] = {
        "televisores": {"screen_size_in": 50, "resolution": "4K", "smart_tv": True},
        "lavadoras": {"capacity_kg": 18, "load_type": "Carga superior"},
        "neveras": {"capacity_l": 300, "no_frost": True},
    }
    return {
        "title": "Televisor Samsung 50 pulgadas 4K",
        "description": "Funciona perfecto, lo vendo porque compré uno más grande. Incluye control.",
        "brand": "Samsung",
        "condition": Condition.good,
        "functional_status": FunctionalStatus.working,
        "price": 850000,
        "attributes": attributes.get(category_slug, {}),
        "city_id": city(db).id,
        "delivery_options": ["pickup"],
    }


def create_listing(
    db: Session,
    seller: User,
    *,
    category_slug: str = "televisores",
    status: ListingStatus = ListingStatus.active,
    images: int = 1,
    **fields: Any,
) -> Listing:
    data = ready_fields(db, category_slug) | fields
    now = utcnow()
    listing = Listing(
        seller_id=seller.id,
        category_id=category(db, category_slug).id,
        slug="publicacion-de-prueba",
        status=status,
        published_at=now if status != ListingStatus.draft else None,
        expires_at=now + timedelta(days=60) if status != ListingStatus.draft else None,
        **data,
    )
    db.add(listing)
    db.flush()
    for position in range(images):
        db.add(
            ListingImage(
                listing_id=listing.id,
                key=f"listings/{listing.id}/fake{position}",
                width=1600,
                height=1200,
                position=position,
            )
        )
    db.commit()
    db.refresh(listing)
    return listing


def jpeg_bytes(width: int = 2400, height: int = 1800, exif_make: str | None = None) -> bytes:
    img = Image.new("RGB", (width, height), (31, 92, 70))
    out = BytesIO()
    if exif_make:
        exif = img.getexif()
        exif[0x010F] = exif_make  # Make
        img.save(out, format="JPEG", quality=85, exif=exif.tobytes())
    else:
        img.save(out, format="JPEG", quality=85)
    return out.getvalue()


@pytest.fixture
def make_user(db: Session) -> Callable[..., User]:
    def _make(**kwargs: Any) -> User:
        return create_user(db, **kwargs)

    return _make


@pytest.fixture
def make_listing(db: Session) -> Callable[..., Listing]:
    def _make(seller: User, **kwargs: Any) -> Listing:
        return create_listing(db, seller, **kwargs)

    return _make
