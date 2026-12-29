"""Panel de la tienda: métricas, pedidos, clientes, reseñas, categorías y auditoría.

Cada acción que modifica algo deja registro en audit_logs dentro de la misma transacción.
"""

import math
from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import Conflict, NotFound
from app.core.errors import ValidationFailed as VF
from app.models.catalog import Category
from app.models.moderation import AuditLog
from app.models.product import Product, ProductStatus
from app.models.review import Review
from app.models.shop import Order, OrderItem, OrderStatus
from app.models.user import User, UserRole, UserStatus
from app.schemas.admin import (
    AdminCategory,
    AdminCustomer,
    AdminOrderRow,
    AdminReview,
    AdminStats,
    AuditOut,
    CategoryIn,
    CategoryUnits,
    CategoryUpdate,
    DayAmount,
    LowStockItem,
)
from app.services import audit, chat
from app.services.attributes import AttributeSchema
from app.services.auth import revoke_all_sessions
from app.services.orders import count_by_status, summary
from app.services.pagination import paginate
from app.services.storefront import clear_impact_cache

PAID_STATES = [OrderStatus.paid, OrderStatus.preparing, OrderStatus.shipped, OrderStatus.delivered]


def _page(items: list[Any], total: int, page: int, page_size: int) -> dict[str, Any]:
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": math.ceil(total / page_size) if total else 0,
    }


# --- Métricas -------------------------------------------------------------------------------


def _local_midnight_utc(days_ago: int = 0) -> datetime:
    tz = ZoneInfo(settings.timezone)
    local = datetime.now(tz).replace(hour=0, minute=0, second=0, microsecond=0)
    return (local - timedelta(days=days_ago)).astimezone(ZoneInfo("UTC"))


def _revenue_since(db: Session, since: datetime) -> tuple[int, int]:
    total, count = db.execute(
        select(func.coalesce(func.sum(Order.total), 0), func.count(Order.id)).where(
            Order.status.in_(PAID_STATES), Order.paid_at >= since
        )
    ).one()
    return int(total), int(count)


def stats(db: Session) -> AdminStats:
    revenue_today, _ = _revenue_since(db, _local_midnight_utc())
    revenue_7d, _ = _revenue_since(db, _local_midnight_utc(6))
    revenue_30d, orders_30d = _revenue_since(db, _local_midnight_utc(29))
    counts = count_by_status(db)

    tz = ZoneInfo(settings.timezone)
    start = _local_midnight_utc(29)
    by_day: dict[Any, list[int]] = {}
    for paid_at, total in db.execute(
        select(Order.paid_at, Order.total).where(
            Order.status.in_(PAID_STATES), Order.paid_at >= start
        )
    ):
        if paid_at is None:
            continue
        day = paid_at.astimezone(tz).date()
        bucket = by_day.setdefault(day, [0, 0])
        bucket[0] += 1
        bucket[1] += total
    today = datetime.now(tz).date()
    per_day = [
        DayAmount(day=d, orders=by_day.get(d, [0, 0])[0], revenue=by_day.get(d, [0, 0])[1])
        for d in (today - timedelta(days=offset) for offset in range(29, -1, -1))
    ]

    group = Category.__table__.alias("grp")
    units = db.execute(
        select(func.coalesce(group.c.name, Category.name), func.sum(OrderItem.quantity))
        .join(Order, Order.id == OrderItem.order_id)
        .join(Product, Product.id == OrderItem.product_id)
        .join(Category, Category.id == Product.category_id)
        .outerjoin(group, group.c.id == Category.parent_id)
        .where(Order.status.in_(PAID_STATES), Order.paid_at >= start)
        .group_by(func.coalesce(group.c.name, Category.name))
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(8)
    )
    low = db.scalars(
        select(Product)
        .where(
            Product.status == ProductStatus.active, Product.stock <= settings.low_stock_threshold
        )
        .order_by(Product.stock, Product.title)
        .limit(8)
    )
    week_ago = utcnow() - timedelta(days=7)
    return AdminStats(
        revenue_today=revenue_today,
        revenue_7d=revenue_7d,
        revenue_30d=revenue_30d,
        orders_30d=orders_30d,
        average_ticket_30d=round(revenue_30d / orders_30d) if orders_30d else 0,
        to_prepare=counts.get("paid", 0),
        to_ship=counts.get("preparing", 0),
        pending_payment=counts.get("pending_payment", 0),
        needs_review=db.scalar(select(func.count()).select_from(Order).where(Order.needs_review))
        or 0,
        unread_messages=chat.unread_for_staff(db),
        customers_total=db.scalar(
            select(func.count()).select_from(User).where(User.role == UserRole.user)
        )
        or 0,
        customers_new_7d=db.scalar(
            select(func.count())
            .select_from(User)
            .where(User.role == UserRole.user, User.created_at >= week_ago)
        )
        or 0,
        products_active=db.scalar(
            select(func.count()).select_from(Product).where(Product.status == ProductStatus.active)
        )
        or 0,
        out_of_stock=db.scalar(
            select(func.count())
            .select_from(Product)
            .where(Product.status == ProductStatus.active, Product.stock == 0)
        )
        or 0,
        low_stock=[LowStockItem(id=p.id, title=p.title, stock=p.stock) for p in low],
        revenue_per_day=per_day,
        units_by_category=[CategoryUnits(category=name, units=int(n)) for name, n in units],
        status_counts=counts,
    )


# --- Pedidos --------------------------------------------------------------------------------


def order_row(order: Order) -> AdminOrderRow:
    return AdminOrderRow(
        **summary(order).model_dump(),
        customer_name=order.recipient_name,
        customer_email=order.user.email,
        city_name=order.city_name,
        needs_review=order.needs_review,
    )


def list_orders(
    db: Session,
    *,
    status: OrderStatus | None,
    needs_review: bool,
    q: str | None,
    page: int,
    page_size: int,
) -> dict[str, Any]:
    stmt = select(Order).join(User, User.id == Order.user_id).options(selectinload(Order.items))
    if status is not None:
        stmt = stmt.where(Order.status == status)
    if needs_review:
        stmt = stmt.where(Order.needs_review.is_(True))
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Order.code).like(like),
                func.lower(User.email).like(like),
                func.lower(Order.recipient_name).like(like),
                func.lower(Order.phone).like(like),
            )
        )
    stmt = stmt.order_by(Order.created_at.desc(), Order.id.desc())
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    return _page([order_row(o) for o in items], total, page, page_size)


# --- Clientes -------------------------------------------------------------------------------


def _admin_customer(db: Session, user: User) -> AdminCustomer:
    count, spent = db.execute(
        select(func.count(Order.id), func.coalesce(func.sum(Order.total), 0)).where(
            Order.user_id == user.id, Order.status.in_(PAID_STATES)
        )
    ).one()
    return AdminCustomer(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        status=user.status,
        suspended_reason=user.suspended_reason,
        email_verified=user.email_verified,
        orders_count=int(count),
        total_spent=int(spent),
        created_at=user.created_at,
        last_login_at=user.last_login_at,
    )


def customer_orders(db: Session, user_id: int) -> list[AdminOrderRow]:
    orders = db.scalars(
        select(Order)
        .where(Order.user_id == user_id)
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc())
        .limit(50)
    )
    return [order_row(o) for o in orders]


# --- Cuentas -------------------------------------------------------------------------------


def list_users(
    db: Session, status: UserStatus | None, q: str | None, page: int, page_size: int
) -> dict[str, Any]:
    stmt = select(User).order_by(User.created_at.desc(), User.id.desc())
    if status:
        stmt = stmt.where(User.status == status)
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                User.email.ilike(like),
                User.display_name.ilike(like),
                User.full_name.ilike(like),
            )
        )
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    return _page([_admin_customer(db, u) for u in items], total, page, page_size)


def _suspend(db: Session, admin: User, user: User, reason: str, ip: str | None) -> None:
    if user.id == admin.id:
        raise Conflict("No puedes suspender tu propia cuenta.")
    if user.status == UserStatus.deleted:
        raise Conflict("Esa cuenta fue eliminada.")
    user.status = UserStatus.suspended
    user.suspended_reason = reason
    revoke_all_sessions(db, user.id, commit=False)
    audit.record(db, admin, "user.suspend", "user", user.id, ip, reason=reason)


def suspend_user(
    db: Session, admin: User, user_id: int, reason: str, ip: str | None
) -> AdminCustomer:
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("No encontramos ese usuario.")
    _suspend(db, admin, user, reason, ip)
    db.commit()
    db.refresh(user)
    return _admin_customer(db, user)


def reactivate_user(db: Session, admin: User, user_id: int, ip: str | None) -> AdminCustomer:
    user = db.get(User, user_id)
    if user is None or user.status == UserStatus.deleted:
        raise NotFound("No encontramos ese usuario.")
    user.status = UserStatus.active
    user.suspended_reason = None
    audit.record(db, admin, "user.reactivate", "user", user.id, ip)
    db.commit()
    db.refresh(user)
    return _admin_customer(db, user)


def set_role(
    db: Session, admin: User, user_id: int, role: UserRole, ip: str | None
) -> AdminCustomer:
    user = db.get(User, user_id)
    if user is None or user.status == UserStatus.deleted:
        raise NotFound("No encontramos ese usuario.")
    if user.id == admin.id and role != UserRole.admin:
        raise Conflict("No puedes quitarte tu propio rol de administrador.")
    previous = user.role
    user.role = role
    audit.record(db, admin, "user.role", "user", user.id, ip, previous=previous, role=role)
    db.commit()
    db.refresh(user)
    return _admin_customer(db, user)


# --- Reseñas -------------------------------------------------------------------------------


def admin_review(review: Review) -> AdminReview:
    return AdminReview(
        id=review.id,
        rating=review.rating,
        comment=review.comment,
        is_hidden=review.is_hidden,
        author_name=review.user.display_name,
        author_email=review.user.email,
        product_id=review.product_id,
        product_title=review.product.title if review.product else None,
        order_code=None,
        created_at=review.created_at,
    )


def list_reviews(
    db: Session, *, hidden: bool | None, rating: int | None, page: int, page_size: int
) -> dict[str, Any]:
    stmt = select(Review).order_by(Review.created_at.desc(), Review.id.desc())
    if hidden is not None:
        stmt = stmt.where(Review.is_hidden.is_(hidden))
    if rating is not None:
        stmt = stmt.where(Review.rating == rating)
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    codes = dict(
        db.execute(
            select(OrderItem.id, Order.code)
            .join(Order, Order.id == OrderItem.order_id)
            .where(OrderItem.id.in_([r.order_item_id for r in items]))
        ).tuples()
    )
    rows = []
    for review in items:
        row = admin_review(review)
        row.order_code = codes.get(review.order_item_id)
        rows.append(row)
    return _page(rows, total, page, page_size)


# --- Categorías -----------------------------------------------------------------------------


def _validate_schema(raw: dict[str, Any]) -> dict[str, Any]:
    try:
        return AttributeSchema.model_validate(raw).model_dump(exclude_none=True)
    except ValidationError as exc:
        first = exc.errors()[0]
        message = str(first.get("msg", "Esquema no válido.")).removeprefix("Value error, ")
        raise VF(fields={"attribute_schema": message}) from exc


def _admin_category(db: Session, category: Category) -> AdminCategory:
    products = (
        db.scalar(
            select(func.count()).select_from(Product).where(Product.category_id == category.id)
        )
        or 0
    )
    return AdminCategory(
        id=category.id,
        parent_id=category.parent_id,
        slug=category.slug,
        name=category.name,
        icon=category.icon,
        description=category.description,
        attribute_schema=category.attribute_schema or {"fields": []},
        avg_weight_kg=category.avg_weight_kg,
        sort_order=category.sort_order,
        is_active=category.is_active,
        products_count=products,
    )


def list_categories(db: Session) -> list[AdminCategory]:
    cats = db.scalars(
        select(Category).order_by(Category.parent_id.nullsfirst(), Category.sort_order)
    )
    return [_admin_category(db, c) for c in cats]


def create_category(db: Session, admin: User, data: CategoryIn, ip: str | None) -> AdminCategory:
    if db.scalar(select(Category.id).where(Category.slug == data.slug)):
        raise VF(fields={"slug": "Ya existe una categoría con ese slug."})
    if data.parent_id is not None:
        parent = db.get(Category, data.parent_id)
        if parent is None or parent.parent_id is not None:
            raise VF(fields={"parent_id": "El grupo padre no es válido (solo hay dos niveles)."})
    category = Category(
        parent_id=data.parent_id,
        slug=data.slug,
        name=data.name,
        icon=data.icon,
        description=data.description,
        attribute_schema=_validate_schema(data.attribute_schema),
        avg_weight_kg=data.avg_weight_kg,
        sort_order=data.sort_order,
        is_active=data.is_active,
    )
    db.add(category)
    db.flush()
    audit.record(db, admin, "category.create", "category", category.id, ip, slug=data.slug)
    db.commit()
    db.refresh(category)
    return _admin_category(db, category)


def update_category(
    db: Session, admin: User, category_id: int, data: CategoryUpdate, ip: str | None
) -> AdminCategory:
    category = db.get(Category, category_id)
    if category is None:
        raise NotFound("No encontramos esa categoría.")
    changes = data.model_dump(exclude_unset=True)
    if "attribute_schema" in changes and changes["attribute_schema"] is not None:
        changes["attribute_schema"] = _validate_schema(changes["attribute_schema"])
    for field in ("name", "icon", "is_active", "sort_order", "attribute_schema"):
        if field in changes and changes[field] is None:
            changes.pop(field)
    for field, value in changes.items():
        setattr(category, field, value)
    audit.record(db, admin, "category.update", "category", category.id, ip, fields=sorted(changes))
    db.commit()
    db.refresh(category)
    clear_impact_cache()
    return _admin_category(db, category)


# --- Auditoría ------------------------------------------------------------------------------


def list_audit(
    db: Session,
    action: str | None,
    entity_type: str | None,
    actor_id: int | None,
    page: int,
    page_size: int,
) -> dict[str, Any]:
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    return _page(
        [
            AuditOut(
                id=a.id,
                actor_id=a.actor_id,
                actor_name=a.actor.display_name if a.actor else None,
                action=a.action,
                entity_type=a.entity_type,
                entity_id=a.entity_id,
                meta=a.meta or {},
                created_at=a.created_at,
            )
            for a in items
        ],
        total,
        page,
        page_size,
    )
