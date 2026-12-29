"""Tareas periódicas. Cada una abre su sesión y es idempotente."""

from collections.abc import Callable
from datetime import date, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, utcnow
from app.jobs.scheduler import register_job
from app.models.product import Product, ProductStatus, ProductView
from app.models.user import RefreshToken, UserToken
from app.services import images
from app.services.orders import expire_unpaid_orders


def daily_cleanup(db: Session) -> dict[str, int]:
    now = utcnow()
    tokens = db.execute(
        delete(RefreshToken).where(RefreshToken.expires_at < now - timedelta(days=1))
    )
    mail_tokens = db.execute(
        delete(UserToken).where(UserToken.expires_at < now - timedelta(days=1))
    )
    views = db.execute(
        delete(ProductView).where(ProductView.view_date < date.today() - timedelta(days=30))
    )
    # Borradores abandonados hace más de 90 días que nunca se publicaron.
    stale = list(
        db.scalars(
            select(Product).where(
                Product.status == ProductStatus.draft,
                Product.published_at.is_(None),
                Product.updated_at < now - timedelta(days=90),
            )
        )
    )
    keys = [img.key for product in stale for img in product.images]
    for product in stale:
        db.delete(product)
    db.commit()
    for key in keys:
        images.delete_image(key)
    return {
        "refresh_tokens": getattr(tokens, "rowcount", 0),
        "user_tokens": getattr(mail_tokens, "rowcount", 0),
        "product_views": getattr(views, "rowcount", 0),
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


register_job("expire_unpaid_orders", 5 * 60)(_run(expire_unpaid_orders))
register_job("daily_cleanup", 24 * 60 * 60)(_run(daily_cleanup))
