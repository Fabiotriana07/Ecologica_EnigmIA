"""Perfiles públicos: datos del vendedor, sus publicaciones activas y reseñas."""

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import NotFound
from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from app.schemas.public import ListingPage, PublicProfile, ReviewPage
from app.services import listing_hooks
from app.services.pagination import paginate
from app.services.public_listings import seller_out, to_cards
from app.services.sales import items_reused_by


def get_public_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.status != UserStatus.active:
        raise NotFound("No encontramos este perfil.")
    return user


def public_profile(db: Session, user_id: int) -> PublicProfile:
    user = get_public_user(db, user_id)
    base = seller_out(db, user)
    return PublicProfile(
        **base.model_dump(),
        bio=user.bio,
        items_reused=items_reused_by(db, user.id),
    )


def user_listings(
    db: Session, user_id: int, viewer: User | None, page: int, page_size: int
) -> ListingPage:
    get_public_user(db, user_id)
    stmt = (
        select(Listing)
        .where(Listing.seller_id == user_id, Listing.status == ListingStatus.active)
        .options(selectinload(Listing.images))
        .order_by(Listing.published_at.desc(), Listing.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return ListingPage(
        items=to_cards(db, items, viewer), total=total, page=page, page_size=page_size, pages=pages
    )


def user_reviews(db: Session, user_id: int, page: int, page_size: int) -> ReviewPage:
    get_public_user(db, user_id)
    return listing_hooks.reviews_for_user(db, user_id, page, page_size)
