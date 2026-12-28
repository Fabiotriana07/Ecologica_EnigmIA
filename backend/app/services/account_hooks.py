"""Efectos de eliminar una cuenta sobre otros dominios."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.listing import Listing, ListingStatus
from app.models.user import User


def on_account_deleted(db: Session, user: User) -> None:
    """Se llama dentro de la transacción de anonimización: retira sus publicaciones no vendidas."""
    from app.services.listings import soft_delete

    listings = db.scalars(
        select(Listing).where(
            Listing.seller_id == user.id,
            Listing.status.not_in([ListingStatus.sold, ListingStatus.deleted]),
        )
    )
    for listing in listings:
        soft_delete(db, listing)
