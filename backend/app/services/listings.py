"""Publicaciones: borradores, edición, máquina de estados y fotos (ESPECIFICACION.md §5)."""

import re
import unicodedata
from datetime import datetime, timedelta
from typing import BinaryIO
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import (
    EmailNotVerified,
    InvalidStateTransition,
    LimitExceeded,
    NotFound,
    ValidationFailed,
)
from app.models.listing import FunctionalStatus, Listing, ListingImage, ListingStatus
from app.models.user import User
from app.schemas.catalog import CategoryRef
from app.schemas.listing import (
    CoverOut,
    ImageOut,
    ListingCreate,
    ListingUpdate,
    MyListingItem,
    MyListingsOut,
    OwnerListing,
)
from app.services import images as image_service
from app.services import listing_hooks
from app.services.attributes import parse_schema, validate_attributes
from app.services.catalog import city_out, require_city, require_leaf_category
from app.services.pagination import paginate

S = ListingStatus
EDITABLE = {S.draft, S.active, S.paused, S.expired}
ALL_STATUSES = set(S)

# acción → (estados de origen permitidos, estado destino)
TRANSITIONS: dict[str, tuple[set[ListingStatus], ListingStatus | None]] = {
    "publish": ({S.draft}, S.active),
    "pause": ({S.active}, S.paused),
    "resume": ({S.paused}, S.active),
    "renew": ({S.expired}, S.active),
    "reserve": ({S.active}, S.reserved),
    "unreserve": ({S.reserved}, S.active),
    "mark_sold": ({S.active, S.reserved, S.paused}, S.sold),
    "expire": ({S.active}, S.expired),
    "delete": (ALL_STATUSES - {S.sold, S.deleted}, S.deleted),
    "hide": (ALL_STATUSES - {S.deleted}, S.hidden),
    "restore": ({S.hidden}, None),  # vuelve al estado anterior
}

_STATUS_TEXT = {
    S.draft: "en borrador",
    S.active: "activa",
    S.paused: "pausada",
    S.reserved: "reservada",
    S.sold: "vendida",
    S.expired: "vencida",
    S.hidden: "oculta por moderación",
    S.deleted: "eliminada",
}


def check_transition(listing: Listing, action: str) -> ListingStatus | None:
    allowed, target = TRANSITIONS[action]
    if listing.status not in allowed:
        raise InvalidStateTransition(
            f"No se puede hacer esto con una publicación {_STATUS_TEXT[listing.status]}."
        )
    return target


# --- Utilidades -----------------------------------------------------------------------------


def slugify(text: str | None) -> str:
    if not text:
        return "publicacion"
    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return slug[:90].rstrip("-") or "publicacion"


def current_year() -> int:
    return datetime.now(ZoneInfo(settings.timezone)).year


def title_issue(title: str | None) -> str | None:
    if not title or len(title) < 10:
        return "El título debe tener al menos 10 caracteres."
    letters = [c for c in title if c.isalpha()]
    if len(letters) >= 6 and sum(c.isupper() for c in letters) / len(letters) > 0.7:
        return "Evita escribir todo en mayúsculas."
    return None


def publish_issues(listing: Listing) -> dict[str, str]:
    """Todo lo que falta para que la publicación pueda estar activa."""
    issues: dict[str, str] = {}
    if err := title_issue(listing.title):
        issues["title"] = err
    if not listing.description or len(listing.description) < 30:
        issues["description"] = "La descripción debe tener al menos 30 caracteres."
    if listing.condition is None:
        issues["condition"] = "Elige el estado del aparato."
    if listing.functional_status is None:
        issues["functional_status"] = "Cuéntanos si el aparato funciona."
    elif listing.functional_status != FunctionalStatus.working and (
        not listing.fault_description or len(listing.fault_description) < 10
    ):
        issues["fault_description"] = "Describe la falla (al menos 10 caracteres)."
    if listing.price is None:
        issues["price"] = "Ponle un precio."
    if listing.city_id is None:
        issues["city_id"] = "Elige la ciudad donde está el aparato."
    if not listing.delivery_options:
        issues["delivery_options"] = "Elige al menos una forma de entrega."
    schema = parse_schema(listing.category.attribute_schema)
    _, attr_errors = validate_attributes(schema, listing.attributes, partial=False)
    issues.update(attr_errors)
    if not listing.images:
        issues["images"] = "Agrega al menos una foto."
    return issues


def get_owned_listing(db: Session, user: User, listing_id: int) -> Listing:
    listing = db.get(Listing, listing_id)
    if listing is None or listing.seller_id != user.id or listing.status == S.deleted:
        raise NotFound("No encontramos esa publicación.")
    return listing


def count_active(db: Session, seller_id: int) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Listing)
            .where(Listing.seller_id == seller_id, Listing.status == S.active)
        )
        or 0
    )


def _ensure_active_slot(db: Session, seller_id: int) -> None:
    if count_active(db, seller_id) >= settings.max_active_listings:
        raise LimitExceeded(
            f"Puedes tener máximo {settings.max_active_listings} publicaciones activas. "
            "Pausa o marca como vendida alguna para publicar otra."
        )


def _activate(listing: Listing, now: datetime) -> None:
    listing.status = S.active
    listing.expires_at = now + timedelta(days=settings.listing_expiration_days)
    listing.expiring_notified_at = None


# --- Serialización --------------------------------------------------------------------------


def image_out(image: ListingImage) -> ImageOut:
    return ImageOut(
        id=image.id,
        sm=image.url("sm"),
        md=image.url("md"),
        lg=image.url("lg"),
        width=image.width,
        height=image.height,
        position=image.position,
    )


def cover_out(listing: Listing) -> CoverOut | None:
    cover = listing.cover
    if cover is None:
        return None
    return CoverOut(sm=cover.url("sm"), md=cover.url("md"), width=cover.width, height=cover.height)


def owner_view(listing: Listing) -> OwnerListing:
    return OwnerListing(
        id=listing.id,
        slug=listing.slug,
        status=listing.status,
        category_id=listing.category_id,
        category=CategoryRef.model_validate(listing.category, from_attributes=True),
        title=listing.title,
        description=listing.description,
        brand=listing.brand,
        model=listing.model,
        year=listing.year,
        condition=listing.condition,
        functional_status=listing.functional_status,
        fault_description=listing.fault_description,
        price=listing.price,
        previous_price=listing.previous_price,
        is_negotiable=listing.is_negotiable,
        attributes=listing.attributes or {},
        city=city_out(listing.city) if listing.city else None,
        neighborhood=listing.neighborhood,
        delivery_options=listing.delivery_options or [],
        warranty_days=listing.warranty_days,
        images=[image_out(i) for i in listing.images],
        views_count=listing.views_count,
        favorites_count=listing.favorites_count,
        hidden_reason=listing.hidden_reason,
        published_at=listing.published_at,
        expires_at=listing.expires_at,
        created_at=listing.created_at,
        updated_at=listing.updated_at,
        publish_issues=publish_issues(listing),
    )


# --- Casos de uso ---------------------------------------------------------------------------


def create_draft(db: Session, user: User, data: ListingCreate) -> Listing:
    category = require_leaf_category(db, data.category_id)
    listing = Listing(
        seller_id=user.id,
        category_id=category.id,
        title=data.title or None,
        slug=slugify(data.title),
        attributes={},
        delivery_options=[],
        status=S.draft,
    )
    listing.category = category
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return listing


def update_listing(db: Session, user: User, listing_id: int, data: ListingUpdate) -> Listing:
    listing = get_owned_listing(db, user, listing_id)
    if listing.status not in EDITABLE:
        raise InvalidStateTransition(
            f"No puedes editar una publicación {_STATUS_TEXT[listing.status]}."
        )
    changes = data.model_dump(exclude_unset=True)
    errors: dict[str, str] = {}

    new_category_id = changes.pop("category_id", None)
    if new_category_id is not None and new_category_id != listing.category_id:
        if listing.status != S.draft:
            raise ValidationFailed(
                fields={"category_id": "La categoría solo se puede cambiar en un borrador."}
            )
        category = require_leaf_category(db, new_category_id)
        listing.category_id = category.id
        listing.category = category
        schema = parse_schema(category.attribute_schema)
        listing.attributes = {
            k: v for k, v in (listing.attributes or {}).items() if schema.field(k)
        }

    if (year := changes.get("year")) is not None and year > current_year():
        errors["year"] = f"El año no puede ser mayor a {current_year()}."

    if "attributes" in changes:
        schema = parse_schema(listing.category.attribute_schema)
        cleaned, attr_errors = validate_attributes(
            schema, changes.pop("attributes") or {}, partial=True
        )
        errors.update(attr_errors)
        if not attr_errors:
            listing.attributes = cleaned

    if changes.get("city_id") is not None:
        require_city(db, changes["city_id"])

    if "delivery_options" in changes:
        options = changes.pop("delivery_options") or []
        listing.delivery_options = list(dict.fromkeys(str(o) for o in options))

    if errors:
        db.rollback()
        raise ValidationFailed(fields=errors)

    # Campos que no admiten null
    for field in ("is_negotiable",):
        if field in changes and changes[field] is None:
            changes.pop(field)
    if listing.status != S.draft and "title" in changes and changes["title"] is None:
        changes.pop("title")

    old_price = listing.price
    for field, value in changes.items():
        if isinstance(value, str) and not value:
            value = None
        setattr(listing, field, value)
    if "title" in changes:
        listing.slug = slugify(listing.title)
    if listing.functional_status == FunctionalStatus.working:
        listing.fault_description = None

    if listing.status != S.draft:
        issues = publish_issues(listing)
        if issues:
            db.rollback()
            raise ValidationFailed(fields=issues)

    if listing.status == S.active and old_price is not None and listing.price is not None:
        if listing.price < old_price:
            listing.previous_price = max(old_price, listing.previous_price or 0)
            listing.price_dropped_at = utcnow()
            listing_hooks.on_price_drop(db, listing, old_price)
        elif listing.price > old_price:
            listing.previous_price = None
            listing.price_dropped_at = None

    db.commit()
    db.refresh(listing)
    return listing


def publish(db: Session, user: User, listing_id: int) -> Listing:
    listing = get_owned_listing(db, user, listing_id)
    check_transition(listing, "publish")
    if settings.require_email_verification and not user.email_verified:
        raise EmailNotVerified("Confirma tu correo para publicar. Revisa tu bandeja de entrada.")
    issues = publish_issues(listing)
    if issues:
        raise ValidationFailed("Aún faltan algunos datos para publicar.", fields=issues)
    _ensure_active_slot(db, user.id)
    now = utcnow()
    _activate(listing, now)
    listing.published_at = now
    db.commit()
    db.refresh(listing)
    return listing


def pause(db: Session, user: User, listing_id: int) -> Listing:
    listing = get_owned_listing(db, user, listing_id)
    check_transition(listing, "pause")
    listing.status = S.paused
    db.commit()
    db.refresh(listing)
    return listing


def resume(db: Session, user: User, listing_id: int) -> Listing:
    listing = get_owned_listing(db, user, listing_id)
    check_transition(listing, "resume")
    _ensure_active_slot(db, user.id)
    now = utcnow()
    if listing.expires_at is None or listing.expires_at <= now:
        _activate(listing, now)
    else:
        listing.status = S.active
    db.commit()
    db.refresh(listing)
    return listing


def renew(db: Session, user: User, listing_id: int) -> Listing:
    listing = get_owned_listing(db, user, listing_id)
    check_transition(listing, "renew")
    _ensure_active_slot(db, user.id)
    _activate(listing, utcnow())
    db.commit()
    db.refresh(listing)
    return listing


def delete_listing(db: Session, user: User, listing_id: int) -> None:
    listing = get_owned_listing(db, user, listing_id)
    check_transition(listing, "delete")
    soft_delete(db, listing)
    db.commit()


def soft_delete(db: Session, listing: Listing) -> None:
    listing.status = S.deleted
    listing.deleted_at = utcnow()
    listing_hooks.on_listing_unavailable(db, listing)


def my_listings(
    db: Session, user: User, status: ListingStatus | None, page: int, page_size: int
) -> MyListingsOut:
    stmt = (
        select(Listing)
        .where(Listing.seller_id == user.id, Listing.status != S.deleted)
        .options(selectinload(Listing.images))
        .order_by(Listing.updated_at.desc(), Listing.id.desc())
    )
    if status is not None:
        stmt = stmt.where(Listing.status == status)
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)

    counts = dict.fromkeys((s.value for s in S if s != S.deleted), 0)
    for st, n in db.execute(
        select(Listing.status, func.count())
        .where(Listing.seller_id == user.id, Listing.status != S.deleted)
        .group_by(Listing.status)
    ):
        counts[str(st)] = n
    conversations = listing_hooks.conversation_counts(db, [i.id for i in items])

    return MyListingsOut(
        items=[
            MyListingItem(
                id=item.id,
                slug=item.slug,
                title=item.title,
                price=item.price,
                status=item.status,
                cover=cover_out(item),
                images_count=len(item.images),
                views_count=item.views_count,
                favorites_count=item.favorites_count,
                conversations_count=conversations.get(item.id, 0),
                category=CategoryRef.model_validate(item.category, from_attributes=True),
                hidden_reason=item.hidden_reason,
                published_at=item.published_at,
                expires_at=item.expires_at,
                updated_at=item.updated_at,
            )
            for item in items
        ],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        counts=counts,
    )


# --- Fotos ----------------------------------------------------------------------------------


def _ensure_editable(listing: Listing) -> None:
    if listing.status not in EDITABLE:
        raise InvalidStateTransition(
            f"No puedes cambiar las fotos de una publicación {_STATUS_TEXT[listing.status]}."
        )


def add_image(db: Session, user: User, listing_id: int, stream: BinaryIO) -> ListingImage:
    listing = get_owned_listing(db, user, listing_id)
    _ensure_editable(listing)
    if len(listing.images) >= settings.max_images_per_listing:
        raise LimitExceeded(f"Puedes subir máximo {settings.max_images_per_listing} fotos.")
    data = image_service.read_limited(stream)
    stored = image_service.store_listing_image(listing.id, data)
    image = ListingImage(
        listing_id=listing.id,
        key=stored.key,
        width=stored.width,
        height=stored.height,
        position=len(listing.images),
    )
    listing.images.append(image)
    try:
        db.commit()
    except Exception:
        image_service.delete_image(stored.key)
        raise
    db.refresh(image)
    return image


def delete_image(db: Session, user: User, listing_id: int, image_id: int) -> None:
    listing = get_owned_listing(db, user, listing_id)
    _ensure_editable(listing)
    image = next((i for i in listing.images if i.id == image_id), None)
    if image is None:
        raise NotFound("No encontramos esa foto.")
    if listing.status != S.draft and len(listing.images) == 1:
        raise InvalidStateTransition("Una publicación visible necesita al menos una foto.")
    key = image.key
    listing.images.remove(image)
    for position, remaining in enumerate(listing.images):
        remaining.position = position
    db.commit()
    image_service.delete_image(key)


def reorder_images(
    db: Session, user: User, listing_id: int, image_ids: list[int]
) -> list[ListingImage]:
    listing = get_owned_listing(db, user, listing_id)
    _ensure_editable(listing)
    current = {i.id: i for i in listing.images}
    if sorted(image_ids) != sorted(current):
        raise ValidationFailed(
            fields={"image_ids": "La lista debe incluir todas las fotos, una sola vez."}
        )
    for position, image_id in enumerate(image_ids):
        current[image_id].position = position
    db.commit()
    db.expire(listing, ["images"])
    return list(listing.images)
