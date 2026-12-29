"""Banners del inicio y boletín de ofertas."""

import csv
import io
from datetime import datetime
from typing import Any, BinaryIO

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import NotFound, ValidationFailed
from app.models.marketing import Banner, NewsletterSubscriber
from app.models.user import User
from app.schemas.marketing import AdminBanner, BannerImage, BannerIn, BannerOut, SubscriberOut
from app.services import audit
from app.services import images as image_service
from app.services.pagination import paginate

MAX_LIVE_BANNERS = 8


# --- Banners ----------------------------------------------------------------------------------


def _image(banner: Banner) -> BannerImage | None:
    if not banner.image_key:
        return None
    return BannerImage(
        md=banner.image_url("md") or "",
        lg=banner.image_url("lg") or "",
        width=banner.image_width or 0,
        height=banner.image_height or 0,
    )


def banner_status(banner: Banner, now: datetime | None = None) -> str:
    now = now or utcnow()
    if not banner.image_key:
        return "no_image"
    if not banner.is_active:
        return "inactive"
    if banner.starts_at and banner.starts_at > now:
        return "scheduled"
    if banner.ends_at and banner.ends_at <= now:
        return "expired"
    return "live"


def admin_banner(banner: Banner) -> AdminBanner:
    return AdminBanner(
        id=banner.id,
        title=banner.title,
        subtitle=banner.subtitle,
        cta_label=banner.cta_label,
        link_url=banner.link_url,
        show_text=banner.show_text,
        image=_image(banner),
        sort_order=banner.sort_order,
        is_active=banner.is_active,
        starts_at=banner.starts_at,
        ends_at=banner.ends_at,
        status=banner_status(banner),
        created_at=banner.created_at,
        updated_at=banner.updated_at,
    )


def live_banners(db: Session) -> list[BannerOut]:
    """Los que ve el visitante: activos, con imagen y dentro de sus fechas."""
    now = utcnow()
    stmt = (
        select(Banner)
        .where(
            Banner.is_active.is_(True),
            Banner.image_key.is_not(None),
            or_(Banner.starts_at.is_(None), Banner.starts_at <= now),
            or_(Banner.ends_at.is_(None), Banner.ends_at > now),
        )
        .order_by(Banner.sort_order.asc(), Banner.id.asc())
        .limit(MAX_LIVE_BANNERS)
    )
    out = []
    for banner in db.scalars(stmt):
        image = _image(banner)
        if image is None:  # pragma: no cover - filtrado arriba
            continue
        out.append(
            BannerOut(
                id=banner.id,
                title=banner.title,
                subtitle=banner.subtitle,
                cta_label=banner.cta_label,
                link_url=banner.link_url,
                show_text=banner.show_text,
                image=image,
            )
        )
    return out


def list_banners(db: Session) -> list[Banner]:
    return list(db.scalars(select(Banner).order_by(Banner.sort_order.asc(), Banner.id.asc())))


def get_banner(db: Session, banner_id: int) -> Banner:
    banner = db.get(Banner, banner_id)
    if banner is None:
        raise NotFound("No encontramos ese banner.")
    return banner


def _validate(data: BannerIn, banner: Banner | None) -> None:
    fields: dict[str, str] = {}
    if data.cta_label and not data.link_url:
        fields["link_url"] = "El botón necesita un enlace."
    if data.starts_at and data.ends_at and data.ends_at <= data.starts_at:
        fields["ends_at"] = "Debe ser posterior a la fecha de inicio."
    if data.is_active and (banner is None or not banner.image_key):
        fields["is_active"] = "Sube la imagen antes de activarlo."
    if fields:
        raise ValidationFailed(fields=fields)


def create_banner(db: Session, admin: User, data: BannerIn, ip: str | None) -> Banner:
    _validate(data, None)
    banner = Banner(**data.model_dump())
    db.add(banner)
    db.flush()
    audit.record(db, admin, "banner.create", "banner", banner.id, ip, title=banner.title)
    db.commit()
    db.refresh(banner)
    return banner


def update_banner(
    db: Session, admin: User, banner_id: int, data: BannerIn, ip: str | None
) -> Banner:
    banner = get_banner(db, banner_id)
    _validate(data, banner)
    changes: dict[str, Any] = {}
    for key, value in data.model_dump().items():
        if getattr(banner, key) != value:
            changes[key] = value
            setattr(banner, key, value)
    if changes:
        audit.record(db, admin, "banner.update", "banner", banner.id, ip, fields=sorted(changes))
    db.commit()
    db.refresh(banner)
    return banner


def set_banner_image(
    db: Session, admin: User, banner_id: int, stream: BinaryIO, ip: str | None
) -> Banner:
    banner = get_banner(db, banner_id)
    data = image_service.read_limited(stream)
    stored = image_service.store_banner_image(banner.id, data)
    previous = banner.image_key
    banner.image_key, banner.image_width, banner.image_height = (
        stored.key,
        stored.width,
        stored.height,
    )
    audit.record(db, admin, "banner.image", "banner", banner.id, ip)
    try:
        db.commit()
    except Exception:
        image_service.delete_image(stored.key)
        raise
    image_service.delete_image(previous)
    db.refresh(banner)
    return banner


def delete_banner(db: Session, admin: User, banner_id: int, ip: str | None) -> None:
    banner = get_banner(db, banner_id)
    key = banner.image_key
    audit.record(db, admin, "banner.delete", "banner", banner.id, ip, title=banner.title)
    db.delete(banner)
    db.commit()
    image_service.delete_image(key)


def store_seed_image(db: Session, banner: Banner, data: bytes) -> None:
    """Solo para la semilla: guarda la imagen sin auditoría."""
    stored = image_service.store_banner_image(banner.id, data)
    banner.image_key, banner.image_width, banner.image_height = (
        stored.key,
        stored.width,
        stored.height,
    )
    db.flush()


# --- Boletín ----------------------------------------------------------------------------------


def subscribe(db: Session, email: str, source: str) -> bool:
    """Suscribe el correo. Devuelve True si es nuevo. Repetir no es un error (no revela nada)."""
    normalized = email.strip().lower()
    existing = db.scalar(
        select(NewsletterSubscriber).where(NewsletterSubscriber.email == normalized)
    )
    if existing is not None:
        existing.consent_at = utcnow()
        db.commit()
        return False
    db.add(NewsletterSubscriber(email=normalized, source=source))
    db.commit()
    return True


def list_subscribers(db: Session, q: str | None, page: int, page_size: int) -> dict[str, Any]:
    stmt = select(NewsletterSubscriber).order_by(
        NewsletterSubscriber.created_at.desc(), NewsletterSubscriber.id.desc()
    )
    if q:
        stmt = stmt.where(NewsletterSubscriber.email.contains(q.strip().lower()))
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return {
        "items": [SubscriberOut.model_validate(s) for s in items],
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": pages,
    }


def subscribers_csv(db: Session) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["correo", "origen", "suscrito", "ultima_aceptacion"])
    stmt = select(NewsletterSubscriber).order_by(NewsletterSubscriber.created_at.asc())
    for s in db.scalars(stmt):
        writer.writerow([s.email, s.source, s.created_at.isoformat(), s.consent_at.isoformat()])
    return out.getvalue()


def delete_subscriber(db: Session, admin: User, subscriber_id: int, ip: str | None) -> None:
    subscriber = db.get(NewsletterSubscriber, subscriber_id)
    if subscriber is None:
        raise NotFound("No encontramos ese suscriptor.")
    audit.record(db, admin, "newsletter.delete", "newsletter", subscriber.id, ip)
    db.delete(subscriber)
    db.commit()
