"""Puntos de extensión de publicaciones hacia otros dominios (favoritos, chat, notificaciones).

Se completan en las fases siguientes; aquí viven para evitar dependencias circulares.
"""

from sqlalchemy.orm import Session

from app.models.listing import Listing


def on_price_drop(db: Session, listing: Listing, old_price: int) -> None:
    """Se llama dentro de la transacción cuando baja el precio de una publicación activa."""
    return None


def on_listing_unavailable(db: Session, listing: Listing) -> None:
    """Se llama cuando una publicación deja de estar disponible (eliminada, oculta, vendida)."""
    return None


def conversation_counts(db: Session, listing_ids: list[int]) -> dict[int, int]:
    return {}
