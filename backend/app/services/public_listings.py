"""Vistas públicas de publicaciones: tarjetas, detalle (con vistas y permisos), similares."""

import hashlib
import time
from datetime import datetime, timedelta
from typing import Any
from urllib.parse import quote
from zoneinfo import ZoneInfo

from sqlalchemy import func, insert, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import NotFound
from app.models.listing import Listing, ListingStatus, ListingView
from app.models.user import User, UserStatus
from app.schemas.catalog import CategoryRef
from app.schemas.public import (
    ImpactOut,
    ListingCard,
    ListingDetail,
    ListingPermissions,
    ResolvedAttribute,
    SellerOut,
)
from app.services import listing_hooks
from app.services.attributes import parse_schema, resolved_attributes
from app.services.catalog import breadcrumbs, city_out
from app.services.listings import EDITABLE, cover_out, image_out

S = ListingStatus
PUBLIC_DETAIL = {S.active, S.reserved, S.sold}
CONTACTABLE = {S.active, S.reserved}
PRICE_DROP_VISIBLE = timedelta(days=7)


def _visible_previous_price(listing: Listing) -> int | None:
    if (
        listing.previous_price
        and listing.price_dropped_at
        and utcnow() - listing.price_dropped_at <= PRICE_DROP_VISIBLE
    ):
        return listing.previous_price
    return None


def to_card(listing: Listing, favorite_ids: set[int] | None = None) -> ListingCard:
    return ListingCard(
        id=listing.id,
        slug=listing.slug,
        title=listing.title,
        price=listing.price,
        previous_price=_visible_previous_price(listing),
        is_negotiable=listing.is_negotiable,
        condition=listing.condition,
        functional_status=listing.functional_status,
        status=listing.status,
        cover=cover_out(listing),
        images_count=len(listing.images),
        city=city_out(listing.city) if listing.city else None,
        category=CategoryRef.model_validate(listing.category, from_attributes=True),
        published_at=listing.published_at,
        is_favorite=bool(favorite_ids and listing.id in favorite_ids),
    )


def to_cards(db: Session, listings: list[Listing], viewer: User | None) -> list[ListingCard]:
    favorites = listing_hooks.favorite_ids(db, viewer, [li.id for li in listings])
    return [to_card(li, favorites) for li in listings]


def seller_badges(user: User) -> list[str]:
    badges = []
    if user.rating_count >= 5 and user.rating_avg >= 4.5:
        badges.append("trusted")
    if utcnow() - user.created_at < timedelta(days=30):
        badges.append("new")
    return badges


def seller_out(db: Session, user: User) -> SellerOut:
    active = (
        db.scalar(
            select(func.count())
            .select_from(Listing)
            .where(Listing.seller_id == user.id, Listing.status == S.active)
        )
        or 0
    )
    return SellerOut(
        id=user.id,
        display_name=user.display_name,
        avatar_url=user.avatar_url,
        city=user.city.name if user.city else None,
        member_since=user.created_at,
        rating_avg=round(user.rating_avg, 2),
        rating_count=user.rating_count,
        sales_count=user.sales_count,
        active_listings=active,
        badges=seller_badges(user),
    )


def _whatsapp_url(listing: Listing, seller: User) -> str:
    digits = "".join(c for c in (seller.phone or "") if c.isdigit())
    message = (
        f"Hola, vi tu publicación «{listing.title}» en {settings.app_name}. ¿Sigue disponible?"
    )
    return f"https://wa.me/{digits}?text={quote(message)}"


def get_visible_listing(db: Session, listing_id: int, viewer: User | None) -> Listing:
    listing = db.get(Listing, listing_id)
    if listing is None:
        raise NotFound("No encontramos esta publicación. Puede que ya no esté disponible.")
    is_owner = viewer is not None and viewer.id == listing.seller_id
    is_admin = viewer is not None and viewer.is_admin
    if is_admin:
        return listing
    if listing.status == S.deleted:
        raise NotFound("Esta publicación ya no está disponible.")
    if is_owner:
        return listing
    if listing.status not in PUBLIC_DETAIL or listing.seller.status != UserStatus.active:
        raise NotFound("Esta publicación ya no está disponible.")
    return listing


def register_view(db: Session, listing: Listing, viewer: User | None, fingerprint: str) -> None:
    if listing.status not in CONTACTABLE:
        return
    if viewer is not None and viewer.id == listing.seller_id:
        return
    key = f"u{viewer.id}" if viewer else hashlib.sha256(fingerprint.encode()).hexdigest()[:40]
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    result = db.execute(
        insert(ListingView)
        .prefix_with("OR IGNORE")
        .values(listing_id=listing.id, viewer_key=key, view_date=today)
    )
    if getattr(result, "rowcount", 0):
        # Incremento atómico sin tocar updated_at.
        db.execute(
            update(Listing)
            .where(Listing.id == listing.id)
            .values(views_count=Listing.views_count + 1, updated_at=Listing.updated_at)
            .execution_options(synchronize_session=False)
        )
    db.commit()


def to_detail(db: Session, listing: Listing, viewer: User | None) -> ListingDetail:
    seller = listing.seller
    is_owner = viewer is not None and viewer.id == listing.seller_id
    contactable = listing.status in CONTACTABLE and not is_owner
    favorites = listing_hooks.favorite_ids(db, viewer, [listing.id])
    schema = parse_schema(listing.category.attribute_schema)
    card = to_card(listing, favorites)
    show_whatsapp = (
        viewer is not None
        and contactable
        and seller.show_whatsapp
        and bool(seller.phone)
        and seller.status == UserStatus.active
    )
    return ListingDetail(
        **card.model_dump(),
        description=listing.description,
        brand=listing.brand,
        model=listing.model,
        year=listing.year,
        fault_description=listing.fault_description,
        attributes=[
            ResolvedAttribute(**a) for a in resolved_attributes(schema, listing.attributes or {})
        ],
        breadcrumbs=breadcrumbs(listing.category),
        delivery_options=listing.delivery_options or [],
        warranty_days=listing.warranty_days,
        neighborhood=listing.neighborhood,
        images=[image_out(i) for i in listing.images],
        seller=seller_out(db, seller),
        views_count=listing.views_count,
        favorites_count=listing.favorites_count,
        is_owner=is_owner,
        permissions=ListingPermissions(
            can_contact=contactable,
            can_offer=listing.status == S.active and not is_owner,
            can_favorite=not is_owner and listing.status != S.deleted,
            can_edit=is_owner and listing.status in EDITABLE,
            can_report=not is_owner,
        ),
        whatsapp_url=_whatsapp_url(listing, seller) if show_whatsapp else None,
        expires_at=listing.expires_at if is_owner else None,
        hidden_reason=listing.hidden_reason if is_owner else None,
        sold_at=listing.sold_at,
    )


def similar_listings(db: Session, listing: Listing, limit: int = 8) -> list[Listing]:
    stmt = (
        select(Listing)
        .join(User, User.id == Listing.seller_id)
        .where(
            Listing.category_id == listing.category_id,
            Listing.status == S.active,
            Listing.id != listing.id,
            User.status == UserStatus.active,
        )
        .options(selectinload(Listing.images))
    )
    same_city = (Listing.city_id == listing.city_id) if listing.city_id else None
    if listing.price:
        low, high = int(listing.price * 0.6), int(listing.price * 1.4)
        stmt = stmt.where(Listing.price.between(low, high))
        order: list[Any] = [func.abs(Listing.price - listing.price)]
    else:
        order = [Listing.published_at.desc()]
    if same_city is not None:
        order.insert(0, same_city.desc())
    return list(db.scalars(stmt.order_by(*order, Listing.id.desc()).limit(limit)).unique())


# --- Impacto ecológico ----------------------------------------------------------------------

_impact_cache: dict[str, tuple[float, ImpactOut]] = {}
IMPACT_TTL_SECONDS = 600


def impact_stats(db: Session) -> ImpactOut:
    cached = _impact_cache.get("impact")
    if cached and time.monotonic() - cached[0] < IMPACT_TTL_SECONDS:
        return cached[1]
    items, kg = listing_hooks.reused_totals(db)
    active = (
        db.scalar(select(func.count()).select_from(Listing).where(Listing.status == S.active)) or 0
    )
    result = ImpactOut(items_reused=items, kg_reused=round(kg, 1), active_listings=active)
    _impact_cache["impact"] = (time.monotonic(), result)
    return result


def clear_impact_cache() -> None:
    _impact_cache.clear()
