"""Tareas periódicas (ESPECIFICACION.md §5.12). Cada una abre su sesión y es idempotente."""

from collections.abc import Callable
from datetime import date, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, utcnow
from app.jobs.scheduler import register_job
from app.models.listing import Listing, ListingStatus, ListingView
from app.models.user import RefreshToken, UserToken
from app.services import images, notifications
from app.services.offers import expire_offers

S = ListingStatus
EXPIRING_NOTICE = timedelta(days=3)


def expire_listings(db: Session) -> int:
    now = utcnow()
    listings = list(
        db.scalars(select(Listing).where(Listing.status == S.active, Listing.expires_at <= now))
    )
    for listing in listings:
        listing.status = S.expired
        notifications.notify(
            db,
            listing.seller_id,
            "listing_expired",
            "Tu publicación venció",
            f"«{listing.title}» ya no aparece en las búsquedas. Renuévala con un clic.",
            "/mis-publicaciones?estado=expired",
            listing_id=listing.id,
        )
    db.commit()
    return len(listings)


def notify_expiring(db: Session) -> int:
    now = utcnow()
    listings = list(
        db.scalars(
            select(Listing).where(
                Listing.status == S.active,
                Listing.expires_at <= now + EXPIRING_NOTICE,
                Listing.expires_at > now,
                Listing.expiring_notified_at.is_(None),
            )
        )
    )
    for listing in listings:
        listing.expiring_notified_at = now
        notifications.notify(
            db,
            listing.seller_id,
            "listing_expiring",
            "Tu publicación vence pronto",
            f"«{listing.title}» vence en menos de 3 días.",
            "/mis-publicaciones",
            listing_id=listing.id,
        )
    db.commit()
    return len(listings)


def daily_cleanup(db: Session) -> dict[str, int]:
    now = utcnow()
    tokens = db.execute(
        delete(RefreshToken).where(RefreshToken.expires_at < now - timedelta(days=1))
    )
    mail_tokens = db.execute(
        delete(UserToken).where(UserToken.expires_at < now - timedelta(days=1))
    )
    views = db.execute(
        delete(ListingView).where(ListingView.view_date < date.today() - timedelta(days=30))
    )
    stale = list(
        db.scalars(
            select(Listing).where(
                Listing.status == S.draft, Listing.updated_at < now - timedelta(days=30)
            )
        )
    )
    keys = [img.key for listing in stale for img in listing.images]
    for listing in stale:
        db.delete(listing)
    db.commit()
    for key in keys:
        images.delete_image(key)
    return {
        "refresh_tokens": getattr(tokens, "rowcount", 0),
        "user_tokens": getattr(mail_tokens, "rowcount", 0),
        "listing_views": getattr(views, "rowcount", 0),
        "drafts": len(stale),
    }


def _run(func: Callable[[Session], object]) -> Callable[[], object]:
    def wrapper() -> object:
        db = SessionLocal()
        try:
            return func(db)
        finally:
            db.close()

    wrapper.__name__ = func.__name__
    return wrapper


register_job("expire_listings", 15 * 60)(_run(expire_listings))
register_job("notify_expiring", 15 * 60)(_run(notify_expiring))
register_job("expire_offers", 15 * 60)(_run(expire_offers))
register_job("daily_cleanup", 24 * 60 * 60)(_run(daily_cleanup))
