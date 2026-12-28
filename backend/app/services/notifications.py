"""Notificaciones dentro de la app (ESPECIFICACION.md §5.10).

El backend escribe título, cuerpo y enlace; el frontend solo los muestra.
"""

from datetime import timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import NotFound
from app.models.notification import Notification
from app.models.user import User
from app.schemas.chat import NotificationOut, NotificationPage
from app.services.pagination import paginate


def notify(
    db: Session,
    user_id: int,
    type_: str,
    title: str,
    body: str,
    link: str | None = None,
    *,
    group_key: str | None = None,
    group_value: int | None = None,
    **extra: Any,
) -> Notification | None:
    """Crea una notificación (sin commit).

    Con group_key/group_value no se duplica si ya hay una sin leer del mismo tipo y grupo
    (p. ej. un aviso por conversación con mensajes nuevos).
    """
    if group_key is not None:
        existing = db.scalar(
            select(Notification.id).where(
                Notification.user_id == user_id,
                Notification.type == type_,
                Notification.read_at.is_(None),
                func.json_extract(Notification.data, f"$.{group_key}") == group_value,
            )
        )
        if existing:
            return None
        extra[group_key] = group_value
    notification = Notification(
        user_id=user_id,
        type=type_,
        data={"title": title, "body": body, "link": link, **extra},
    )
    db.add(notification)
    return notification


def recently_notified(
    db: Session, user_id: int, type_: str, key: str, value: int, within: timedelta
) -> bool:
    return (
        db.scalar(
            select(Notification.id).where(
                Notification.user_id == user_id,
                Notification.type == type_,
                Notification.created_at >= utcnow() - within,
                func.json_extract(Notification.data, f"$.{key}") == value,
            )
        )
        is not None
    )


def to_out(n: Notification) -> NotificationOut:
    data = dict(n.data or {})
    return NotificationOut(
        id=n.id,
        type=n.type,
        title=str(data.pop("title", "")),
        body=str(data.pop("body", "")),
        link=data.pop("link", None),
        data=data,
        read=n.read_at is not None,
        created_at=n.created_at,
    )


def unread_count(db: Session, user: User) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Notification)
            .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        )
        or 0
    )


def list_notifications(
    db: Session, user: User, unread_only: bool, page: int, page_size: int
) -> NotificationPage:
    stmt = (
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc(), Notification.id.desc())
    )
    if unread_only:
        stmt = stmt.where(Notification.read_at.is_(None))
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return NotificationPage(
        items=[to_out(n) for n in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        unread=unread_count(db, user),
    )


def mark_read(db: Session, user: User, notification_id: int) -> None:
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user.id:
        raise NotFound("No encontramos esa notificación.")
    if n.read_at is None:
        n.read_at = utcnow()
        db.commit()


def mark_all_read(db: Session, user: User) -> None:
    db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.read_at.is_(None))
        .values(read_at=utcnow())
    )
    db.commit()


def mark_group_read(db: Session, user_id: int, type_: str, key: str, value: int) -> None:
    db.execute(
        update(Notification)
        .where(
            Notification.user_id == user_id,
            Notification.type == type_,
            Notification.read_at.is_(None),
            func.json_extract(Notification.data, f"$.{key}") == value,
        )
        .values(read_at=utcnow())
        .execution_options(synchronize_session=False)
    )
