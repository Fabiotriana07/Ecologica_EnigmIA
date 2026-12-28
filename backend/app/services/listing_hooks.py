"""Puntos de extensión de publicaciones hacia otros dominios (favoritos, chat, notificaciones).

Se completan en las fases siguientes; aquí viven para evitar dependencias circulares.
"""

from typing import TYPE_CHECKING

from sqlalchemy.orm import Session

from app.models.listing import Listing
from app.models.user import User

if TYPE_CHECKING:
    from app.schemas.public import ReviewPage


def on_price_drop(db: Session, listing: Listing, old_price: int) -> None:
    """Se llama dentro de la transacción cuando baja el precio de una publicación activa."""
    from app.services.offers import notify_price_drop

    notify_price_drop(db, listing, old_price)


def on_listing_unavailable(db: Session, listing: Listing) -> None:
    """Se llama cuando una publicación deja de estar disponible (eliminada, oculta, vendida)."""
    from app.services.offers import close_offers_for_unavailable

    close_offers_for_unavailable(db, listing)


def conversation_counts(db: Session, listing_ids: list[int]) -> dict[int, int]:
    from app.services.chat import conversation_counts as _counts

    return _counts(db, listing_ids)


def favorite_ids(db: Session, viewer: User | None, listing_ids: list[int]) -> set[int]:
    """Ids de las publicaciones (de la lista) que el usuario tiene en favoritos."""
    from app.services.favorites import favorite_ids as _favorite_ids

    return _favorite_ids(db, viewer, listing_ids)


def reused_totals(db: Session) -> tuple[int, float]:
    """(aparatos vendidos, kg reutilizados estimados)."""
    from app.services.sales import reused_totals as _totals

    return _totals(db)


def reviews_for_user(db: Session, user_id: int, page: int, page_size: int) -> "ReviewPage":
    """Reseñas visibles recibidas por un usuario."""
    from app.services.sales import reviews_for_user as _reviews

    return _reviews(db, user_id, page, page_size)
