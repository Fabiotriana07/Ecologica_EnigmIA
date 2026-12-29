"""Tarifas de envío por ciudad y direcciones de entrega de los clientes."""

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.models.catalog import City
from app.models.shop import Address, ShippingRate
from app.models.user import User
from app.schemas.shop import AddressIn, AddressOut, ShippingCityOut, ShippingOption
from app.services import audit
from app.services.catalog import city_out, require_city

MAX_ADDRESSES = 10


# --- Tarifas ----------------------------------------------------------------------------------


def active_rate(db: Session, city_id: int | None) -> ShippingRate | None:
    if city_id is None:
        return None
    return db.scalar(
        select(ShippingRate).where(ShippingRate.city_id == city_id, ShippingRate.is_active)
    )


def option(rate: ShippingRate | None) -> ShippingOption | None:
    if rate is None:
        return None
    return ShippingOption(price=rate.price, days_min=rate.days_min, days_max=rate.days_max)


def shipping_cities(db: Session) -> list[ShippingCityOut]:
    rates = db.scalars(
        select(ShippingRate)
        .join(City, City.id == ShippingRate.city_id)
        .where(ShippingRate.is_active)
        .order_by(City.name)
    )
    return [
        ShippingCityOut(
            city=city_out(r.city), price=r.price, days_min=r.days_min, days_max=r.days_max
        )
        for r in rates
    ]


def list_rates(db: Session) -> list[ShippingRate]:
    return list(
        db.scalars(
            select(ShippingRate).join(City, City.id == ShippingRate.city_id).order_by(City.name)
        )
    )


def upsert_rate(
    db: Session,
    admin: User,
    *,
    city_id: int,
    price: int,
    days_min: int,
    days_max: int,
    is_active: bool,
    ip: str | None,
) -> ShippingRate:
    require_city(db, city_id)
    rate = db.scalar(select(ShippingRate).where(ShippingRate.city_id == city_id))
    if rate is None:
        rate = ShippingRate(city_id=city_id, price=price, days_min=days_min, days_max=days_max)
        db.add(rate)
    rate.price, rate.days_min, rate.days_max, rate.is_active = price, days_min, days_max, is_active
    db.flush()
    audit.record(
        db, admin, "shipping.upsert", "shipping_rate", rate.id, ip,
        city_id=city_id, price=price, days=f"{days_min}-{days_max}", active=is_active,
    )  # fmt: skip
    db.commit()
    db.refresh(rate)
    return rate


def delete_rate(db: Session, admin: User, rate_id: int, ip: str | None) -> None:
    rate = db.get(ShippingRate, rate_id)
    if rate is None:
        raise NotFound("No encontramos esa tarifa.")
    audit.record(db, admin, "shipping.delete", "shipping_rate", rate.id, ip, city_id=rate.city_id)
    db.delete(rate)
    db.commit()


# --- Direcciones ------------------------------------------------------------------------------


def address_out(db: Session, address: Address) -> AddressOut:
    return AddressOut(
        id=address.id,
        label=address.label,
        recipient_name=address.recipient_name,
        phone=address.phone,
        city=city_out(address.city),
        address_line=address.address_line,
        address_extra=address.address_extra,
        neighborhood=address.neighborhood,
        notes=address.notes,
        is_default=address.is_default,
        shipping=option(active_rate(db, address.city_id)),
    )


def list_addresses(db: Session, user: User) -> list[Address]:
    return list(
        db.scalars(
            select(Address)
            .where(Address.user_id == user.id)
            .order_by(Address.is_default.desc(), Address.updated_at.desc(), Address.id.desc())
        )
    )


def get_owned_address(db: Session, user: User, address_id: int) -> Address:
    address = db.get(Address, address_id)
    if address is None or address.user_id != user.id:
        raise NotFound("No encontramos esa dirección.")
    return address


def _clear_default(db: Session, user: User, keep_id: int | None = None) -> None:
    stmt = update(Address).where(Address.user_id == user.id, Address.is_default)
    if keep_id is not None:
        stmt = stmt.where(Address.id != keep_id)
    db.execute(stmt.values(is_default=False).execution_options(synchronize_session="fetch"))


def create_address(db: Session, user: User, data: AddressIn) -> Address:
    from app.core.errors import LimitExceeded

    existing = list_addresses(db, user)
    if len(existing) >= MAX_ADDRESSES:
        raise LimitExceeded(f"Puedes guardar máximo {MAX_ADDRESSES} direcciones.")
    require_city(db, data.city_id)
    address = Address(user_id=user.id, **data.model_dump())
    if not existing:
        address.is_default = True
    db.add(address)
    db.flush()
    if address.is_default:
        _clear_default(db, user, keep_id=address.id)
    db.commit()
    db.refresh(address)
    return address


def update_address(db: Session, user: User, address_id: int, data: AddressIn) -> Address:
    address = get_owned_address(db, user, address_id)
    require_city(db, data.city_id)
    was_default = address.is_default
    for field, value in data.model_dump().items():
        setattr(address, field, value)
    if was_default and not address.is_default:
        address.is_default = True  # siempre queda una predeterminada
    if address.is_default:
        _clear_default(db, user, keep_id=address.id)
    db.commit()
    db.refresh(address)
    return address


def delete_address(db: Session, user: User, address_id: int) -> None:
    address = get_owned_address(db, user, address_id)
    was_default = address.is_default
    db.delete(address)
    db.flush()
    if was_default:
        replacement = db.scalar(
            select(Address).where(Address.user_id == user.id).order_by(Address.updated_at.desc())
        )
        if replacement is not None:
            replacement.is_default = True
    db.commit()
