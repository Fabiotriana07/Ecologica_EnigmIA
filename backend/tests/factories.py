"""Factories y helpers de pruebas de la tienda."""

import itertools
from collections.abc import Callable
from io import BytesIO
from typing import Any

import pytest
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.security import create_access_token, hash_password
from app.models.catalog import Category, City
from app.models.product import (
    Condition,
    FunctionalStatus,
    Product,
    ProductImage,
    ProductStatus,
)
from app.models.shop import Address, ShippingRate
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


ATTRIBUTES: dict[str, dict[str, Any]] = {
    "televisores": {"screen_size_in": 50, "resolution": "4K", "smart_tv": True},
    "lavadoras": {"capacity_kg": 18, "load_type": "Carga superior"},
    "neveras": {"capacity_l": 300, "no_frost": True},
}


def ready_fields(category_slug: str = "televisores") -> dict[str, Any]:
    """Campos válidos para publicar en la categoría dada."""
    return {
        "title": "Televisor Samsung 50 pulgadas 4K",
        "description": "Revisado por nuestro equipo, funciona perfecto. Incluye control y base.",
        "brand": "Samsung",
        "condition": Condition.good,
        "functional_status": FunctionalStatus.working,
        "price": 850000,
        "stock": 3,
        "warranty_months": 3,
        "attributes": ATTRIBUTES.get(category_slug, {}),
    }


def create_product(
    db: Session,
    *,
    category_slug: str = "televisores",
    status: ProductStatus = ProductStatus.active,
    images: int = 1,
    **fields: Any,
) -> Product:
    data = ready_fields(category_slug) | fields
    product = Product(
        category_id=category(db, category_slug).id,
        slug="producto-de-prueba",
        status=status,
        published_at=utcnow() if status != ProductStatus.draft else None,
        **data,
    )
    db.add(product)
    db.flush()
    for position in range(images):
        db.add(
            ProductImage(
                product_id=product.id,
                key=f"products/{product.id}/fake{position}",
                width=1600,
                height=1200,
                position=position,
            )
        )
    db.commit()
    db.refresh(product)
    return product


def create_rate(
    db: Session, city_name: str = "Medellín", price: int = 15000, active: bool = True
) -> ShippingRate:
    rate = ShippingRate(
        city_id=city(db, city_name).id, price=price, days_min=1, days_max=3, is_active=active
    )
    db.add(rate)
    db.commit()
    db.refresh(rate)
    return rate


def create_address(db: Session, user: User, city_name: str = "Medellín") -> Address:
    address = Address(
        user_id=user.id,
        recipient_name=user.full_name,
        phone="+573001234567",
        city_id=city(db, city_name).id,
        address_line="Cra. 43A # 12-30",
        is_default=True,
    )
    db.add(address)
    db.commit()
    db.refresh(address)
    return address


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
def make_product(db: Session) -> Callable[..., Product]:
    def _make(**kwargs: Any) -> Product:
        return create_product(db, **kwargs)

    return _make


@pytest.fixture
def admin(db: Session) -> User:
    return create_user(db, full_name="Equipo Tienda", role=UserRole.admin)


@pytest.fixture
def customer(db: Session) -> User:
    return create_user(db, full_name="Carlos Pérez")
