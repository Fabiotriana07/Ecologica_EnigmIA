from sqlalchemy import delete, select, update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session, selectinload

from app.core.errors import Conflict
from app.models.favorite import Favorite
from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from app.schemas.public import ListingPage
from app.services.pagination import paginate
from app.services.public_listings import get_visible_listing, to_card

S = ListingStatus
# En "Mis favoritos" se ven también las vendidas o reservadas (marcadas como tal).
FAVORITE_VISIBLE = [S.active, S.reserved, S.sold, S.paused, S.expired]


def _bump(db: Session, listing_id: int, delta: int) -> None:
    db.execute(
        update(Listing)
        .where(Listing.id == listing_id)
        .values(
            favorites_count=Listing.favorites_count + delta,
            updated_at=Listing.updated_at,
        )
        .execution_options(synchronize_session=False)
    )


def add_favorite(db: Session, user: User, listing_id: int) -> None:
    listing = get_visible_listing(db, listing_id, user)
    if listing.seller_id == user.id:
        raise Conflict("No puedes guardar tu propia publicación en favoritos.")
    result = db.execute(
        insert(Favorite)
        .values(user_id=user.id, listing_id=listing.id)
        .on_conflict_do_nothing(index_elements=["user_id", "listing_id"])
    )
    if getattr(result, "rowcount", 0):
        _bump(db, listing.id, 1)
    db.commit()


def remove_favorite(db: Session, user: User, listing_id: int) -> None:
    result = db.execute(
        delete(Favorite).where(Favorite.user_id == user.id, Favorite.listing_id == listing_id)
    )
    if getattr(result, "rowcount", 0):
        _bump(db, listing_id, -1)
    db.commit()


def favorite_ids(db: Session, user: User | None, listing_ids: list[int]) -> set[int]:
    if user is None or not listing_ids:
        return set()
    rows = db.scalars(
        select(Favorite.listing_id).where(
            Favorite.user_id == user.id, Favorite.listing_id.in_(listing_ids)
        )
    )
    return set(rows)


def my_favorites(db: Session, user: User, page: int, page_size: int) -> ListingPage:
    stmt = (
        select(Listing)
        .join(Favorite, Favorite.listing_id == Listing.id)
        .join(User, User.id == Listing.seller_id)
        .where(
            Favorite.user_id == user.id,
            Listing.status.in_(FAVORITE_VISIBLE),
            User.status == UserStatus.active,
        )
        .options(selectinload(Listing.images))
        .order_by(Favorite.created_at.desc(), Listing.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    ids = {li.id for li in items}
    return ListingPage(
        items=[to_card(li, ids) for li in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def favoriter_ids(db: Session, listing_id: int) -> list[int]:
    """Usuarios que tienen la publicación en favoritos (para avisos de baja de precio)."""
    return list(db.scalars(select(Favorite.user_id).where(Favorite.listing_id == listing_id)))
