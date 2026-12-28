"""Panel de administración: métricas, moderación, usuarios, categorías y auditoría.

Cada acción que modifica algo deja registro en audit_logs dentro de la misma transacción.
"""

import math
from datetime import timedelta
from typing import Any

from pydantic import ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import utcnow
from app.core.errors import Conflict, NotFound
from app.core.errors import ValidationFailed as VF
from app.models.catalog import Category
from app.models.chat import Message, MessageKind
from app.models.listing import Listing, ListingStatus
from app.models.moderation import AuditLog, Report, ReportStatus, ReportTarget
from app.models.sale import Review, Sale
from app.models.user import User, UserRole, UserStatus
from app.schemas.admin import (
    AdminCategory,
    AdminListing,
    AdminReport,
    AdminReview,
    AdminStats,
    AdminUser,
    AuditOut,
    CategoryCount,
    CategoryIn,
    CategoryUpdate,
    DayCount,
    ResolveIn,
    TargetSummary,
)
from app.services import audit, listing_hooks, notifications
from app.services.attributes import AttributeSchema
from app.services.auth import revoke_all_sessions
from app.services.listings import check_transition, cover_out
from app.services.pagination import paginate
from app.services.public_listings import clear_impact_cache
from app.services.reports import target_owner_id
from app.services.sales import recalc_reputation, reused_totals

S = ListingStatus


def _page(items: list[Any], total: int, page: int, page_size: int) -> dict[str, Any]:
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": math.ceil(total / page_size) if total else 0,
    }


# --- Métricas -------------------------------------------------------------------------------


def stats(db: Session) -> AdminStats:
    now = utcnow()
    count = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    users_total = count(
        select(func.count()).select_from(User).where(User.status != UserStatus.deleted)
    )
    users_new = count(
        select(func.count()).select_from(User).where(User.created_at >= now - timedelta(days=7))
    )
    active = count(select(func.count()).select_from(Listing).where(Listing.status == S.active))
    sales_30 = count(
        select(func.count()).select_from(Sale).where(Sale.created_at >= now - timedelta(days=30))
    )
    reports_open = count(
        select(func.count()).select_from(Report).where(Report.status == ReportStatus.open)
    )
    _, kg = reused_totals(db)

    start = (now - timedelta(days=29)).date()
    rows = db.execute(
        select(func.date(Listing.published_at), func.count())
        .where(Listing.published_at >= now - timedelta(days=30))
        .group_by(func.date(Listing.published_at))
    )
    per_day = {str(d): n for d, n in rows}
    days = [start + timedelta(days=i) for i in range(30)]

    parent = Category.__table__.alias("parent")
    by_cat = db.execute(
        select(func.coalesce(parent.c.name, Category.name), func.count(Listing.id))
        .select_from(Listing)
        .join(Category, Category.id == Listing.category_id)
        .outerjoin(parent, parent.c.id == Category.parent_id)
        .where(Listing.status == S.active)
        .group_by(func.coalesce(parent.c.name, Category.name))
        .order_by(func.count(Listing.id).desc())
    )
    return AdminStats(
        users_total=users_total,
        users_new_7d=users_new,
        listings_active=active,
        sales_30d=sales_30,
        reports_open=reports_open,
        kg_reused=round(kg, 1),
        listings_per_day=[DayCount(day=d, count=per_day.get(d.isoformat(), 0)) for d in days],
        active_by_category=[CategoryCount(category=c, count=n) for c, n in by_cat],
    )


# --- Reportes -------------------------------------------------------------------------------


def _target_summary(db: Session, report: Report) -> TargetSummary:
    t, tid = report.target_type, report.target_id
    if t == ReportTarget.listing:
        listing = db.get(Listing, tid)
        if listing:
            return TargetSummary(
                label=listing.title or "Publicación",
                link=f"/p/{listing.id}/{listing.slug}",
                owner_id=listing.seller_id,
                owner_name=listing.seller.display_name,
                status=listing.status.value,
                excerpt=(listing.description or "")[:200] or None,
            )
    elif t == ReportTarget.user:
        user = db.get(User, tid)
        if user:
            return TargetSummary(
                label=user.display_name,
                link=f"/u/{user.id}",
                owner_id=user.id,
                owner_name=user.display_name,
                status=user.status.value,
                excerpt=user.bio,
            )
    elif t == ReportTarget.message:
        message = db.get(Message, tid)
        if message:
            sender = db.get(User, message.sender_id) if message.sender_id else None
            return TargetSummary(
                label="Mensaje",
                link=None,
                owner_id=message.sender_id,
                owner_name=sender.display_name if sender else None,
                status=None,
                excerpt=message.body[:300],
            )
    else:
        review = db.get(Review, tid)
        if review:
            return TargetSummary(
                label=f"Reseña de {review.rating} estrellas",
                link=f"/u/{review.reviewee_id}",
                owner_id=review.reviewer_id,
                owner_name=review.reviewer.display_name,
                status="hidden" if review.is_hidden else "visible",
                excerpt=review.comment,
            )
    return TargetSummary(
        label="Contenido eliminado",
        link=None,
        owner_id=None,
        owner_name=None,
        status=None,
        excerpt=None,
    )


def _report_out(db: Session, report: Report) -> AdminReport:
    open_on_target = (
        db.scalar(
            select(func.count())
            .select_from(Report)
            .where(
                Report.target_type == report.target_type,
                Report.target_id == report.target_id,
                Report.status == ReportStatus.open,
            )
        )
        or 0
    )
    return AdminReport(
        id=report.id,
        target_type=report.target_type,
        target_id=report.target_id,
        reason=report.reason,
        details=report.details,
        status=report.status,
        reporter_id=report.reporter_id,
        reporter_name=report.reporter.display_name,
        resolution_note=report.resolution_note,
        created_at=report.created_at,
        resolved_at=report.resolved_at,
        target=_target_summary(db, report),
        open_reports_on_target=open_on_target,
    )


def list_reports(
    db: Session,
    status: ReportStatus | None,
    target_type: ReportTarget | None,
    page: int,
    page_size: int,
) -> dict[str, Any]:
    stmt = select(Report).order_by(Report.created_at.desc(), Report.id.desc())
    if status:
        stmt = stmt.where(Report.status == status)
    if target_type:
        stmt = stmt.where(Report.target_type == target_type)
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    return _page([_report_out(db, r) for r in items], total, page, page_size)


def resolve_report(
    db: Session, admin: User, report_id: int, data: ResolveIn, ip: str | None
) -> AdminReport:
    report = db.get(Report, report_id)
    if report is None:
        raise NotFound("No encontramos ese reporte.")
    if report.status != ReportStatus.open:
        raise Conflict("Este reporte ya fue atendido.")

    reason = data.resolution_note or "Infringe las normas de la comunidad."
    if data.action == "hide_target":
        _hide_target(db, admin, report, reason, ip)
    elif data.action == "suspend_user":
        owner_id = target_owner_id(db, report.target_type, report.target_id)
        owner = db.get(User, owner_id) if owner_id else None
        if owner is None:
            raise Conflict("No hay un usuario al cual suspender.")
        _suspend(db, admin, owner, reason, ip)

    now = utcnow()
    # Se cierran también los demás reportes abiertos sobre el mismo contenido.
    same = db.scalars(
        select(Report).where(
            Report.target_type == report.target_type,
            Report.target_id == report.target_id,
            Report.status == ReportStatus.open,
        )
    )
    for r in same:
        r.status = ReportStatus(data.status)
        r.resolution_note = data.resolution_note
        r.resolved_by_id = admin.id
        r.resolved_at = now
        notifications.notify(
            db,
            r.reporter_id,
            "report_resolved",
            "Revisamos tu reporte",
            "Gracias por ayudar a cuidar la comunidad. Ya tomamos una decisión sobre lo que "
            "reportaste."
            if data.status == "resolved"
            else "Gracias por avisarnos. Revisamos el contenido y no encontramos una infracción.",
            None,
            report_id=r.id,
        )
    audit.record(
        db,
        admin,
        "report.resolve",
        "report",
        report.id,
        ip,
        status=data.status,
        action=data.action,
        note=data.resolution_note,
    )
    db.commit()
    db.refresh(report)
    return _report_out(db, report)


def _hide_target(db: Session, admin: User, report: Report, reason: str, ip: str | None) -> None:
    if report.target_type == ReportTarget.listing:
        hide_listing(db, admin, report.target_id, reason, ip, commit=False)
    elif report.target_type == ReportTarget.review:
        set_review_hidden(db, admin, report.target_id, True, ip, commit=False)
    elif report.target_type == ReportTarget.message:
        message = db.get(Message, report.target_id)
        if message:
            audit.record(
                db, admin, "message.hide", "message", message.id, ip, original=message.body[:500]
            )
            message.body = "Mensaje ocultado por moderación."
            message.kind = MessageKind.system
    else:
        raise Conflict("Para un usuario, usa la acción de suspender.")


# --- Publicaciones --------------------------------------------------------------------------


def admin_listing(listing: Listing) -> AdminListing:
    return AdminListing(
        id=listing.id,
        slug=listing.slug,
        title=listing.title,
        price=listing.price,
        status=listing.status,
        cover=cover_out(listing),
        seller_id=listing.seller_id,
        seller_name=listing.seller.display_name,
        category=listing.category.name,
        hidden_reason=listing.hidden_reason,
        created_at=listing.created_at,
        published_at=listing.published_at,
    )


def list_listings(
    db: Session, status: ListingStatus | None, q: str | None, page: int, page_size: int
) -> dict[str, Any]:
    stmt = (
        select(Listing)
        .options(selectinload(Listing.images), selectinload(Listing.seller))
        .order_by(Listing.created_at.desc(), Listing.id.desc())
    )
    if status:
        stmt = stmt.where(Listing.status == status)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Listing.title.ilike(like), Listing.brand.ilike(like)))
    items, total, page, page_size, _ = paginate(db, stmt, page, page_size)
    return _page([admin_listing(li) for li in items], total, page, page_size)


def hide_listing(
    db: Session,
    admin: User,
    listing_id: int,
    reason: str,
    ip: str | None,
    *,
    commit: bool = True,
) -> Listing:
    listing = db.get(Listing, listing_id)
    if listing is None:
        raise NotFound("No encontramos esa publicación.")
    check_transition(listing, "hide")
    listing.status_before_hidden = listing.status
    listing.status = S.hidden
    listing.hidden_reason = reason
    listing_hooks.on_listing_unavailable(db, listing)
    notifications.notify(
        db,
        listing.seller_id,
        "listing_hidden",
        "Ocultamos una de tus publicaciones",
        f"«{listing.title}»: {reason}",
        "/mis-publicaciones?estado=hidden",
        listing_id=listing.id,
    )
    audit.record(db, admin, "listing.hide", "listing", listing.id, ip, reason=reason)
    if commit:
        db.commit()
        db.refresh(listing)
    return listing


def restore_listing(db: Session, admin: User, listing_id: int, ip: str | None) -> Listing:
    listing = db.get(Listing, listing_id)
    if listing is None:
        raise NotFound("No encontramos esa publicación.")
    check_transition(listing, "restore")
    listing.status = listing.status_before_hidden or S.paused
    listing.status_before_hidden = None
    listing.hidden_reason = None
    audit.record(db, admin, "listing.restore", "listing", listing.id, ip)
    db.commit()
    db.refresh(listing)
    return listing


# --- Usuarios -------------------------------------------------------------------------------


def _admin_user(db: Session, user: User) -> AdminUser:
    active = (
        db.scalar(
            select(func.count())
            .select_from(Listing)
            .where(Listing.seller_id == user.id, Listing.status == S.active)
        )
        or 0
    )
    return AdminUser(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        full_name=user.full_name,
        role=user.role,
        status=user.status,
        suspended_reason=user.suspended_reason,
        email_verified=user.email_verified,
        active_listings=active,
        sales_count=user.sales_count,
        rating_avg=user.rating_avg,
        rating_count=user.rating_count,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
    )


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
    return _page([_admin_user(db, u) for u in items], total, page, page_size)


def _suspend(db: Session, admin: User, user: User, reason: str, ip: str | None) -> None:
    if user.id == admin.id:
        raise Conflict("No puedes suspender tu propia cuenta.")
    if user.status == UserStatus.deleted:
        raise Conflict("Esa cuenta fue eliminada.")
    user.status = UserStatus.suspended
    user.suspended_reason = reason
    revoke_all_sessions(db, user.id, commit=False)
    audit.record(db, admin, "user.suspend", "user", user.id, ip, reason=reason)


def suspend_user(db: Session, admin: User, user_id: int, reason: str, ip: str | None) -> AdminUser:
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("No encontramos ese usuario.")
    _suspend(db, admin, user, reason, ip)
    db.commit()
    db.refresh(user)
    return _admin_user(db, user)


def reactivate_user(db: Session, admin: User, user_id: int, ip: str | None) -> AdminUser:
    user = db.get(User, user_id)
    if user is None or user.status == UserStatus.deleted:
        raise NotFound("No encontramos ese usuario.")
    user.status = UserStatus.active
    user.suspended_reason = None
    audit.record(db, admin, "user.reactivate", "user", user.id, ip)
    db.commit()
    db.refresh(user)
    return _admin_user(db, user)


def set_role(db: Session, admin: User, user_id: int, role: UserRole, ip: str | None) -> AdminUser:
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
    return _admin_user(db, user)


# --- Reseñas --------------------------------------------------------------------------------


def set_review_hidden(
    db: Session, admin: User, review_id: int, hidden: bool, ip: str | None, *, commit: bool = True
) -> AdminReview:
    review = db.get(Review, review_id)
    if review is None:
        raise NotFound("No encontramos esa reseña.")
    review.is_hidden = hidden
    recalc_reputation(db, review.reviewee_id)
    audit.record(db, admin, "review.hide" if hidden else "review.restore", "review", review.id, ip)
    if commit:
        db.commit()
        db.refresh(review)
    reviewee = db.get(User, review.reviewee_id)
    return AdminReview(
        id=review.id,
        rating=review.rating,
        comment=review.comment,
        is_hidden=review.is_hidden,
        reviewer_name=review.reviewer.display_name,
        reviewee_id=review.reviewee_id,
        reviewee_name=reviewee.display_name if reviewee else "",
        created_at=review.created_at,
    )


# --- Categorías -----------------------------------------------------------------------------


def _validate_schema(raw: dict[str, Any]) -> dict[str, Any]:
    try:
        return AttributeSchema.model_validate(raw).model_dump(exclude_none=True)
    except ValidationError as exc:
        first = exc.errors()[0]
        message = str(first.get("msg", "Esquema no válido.")).removeprefix("Value error, ")
        raise VF(fields={"attribute_schema": message}) from exc


def _admin_category(db: Session, category: Category) -> AdminCategory:
    listings = (
        db.scalar(
            select(func.count())
            .select_from(Listing)
            .where(Listing.category_id == category.id, Listing.status != S.deleted)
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
        listings_count=listings,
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
