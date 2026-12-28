from typing import Any

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import client_ip, require_admin
from app.core.database import get_db
from app.models.listing import ListingStatus
from app.models.moderation import ReportStatus, ReportTarget
from app.models.user import User, UserStatus
from app.schemas.admin import (
    AdminCategory,
    AdminListing,
    AdminPage,
    AdminReport,
    AdminReview,
    AdminStats,
    AdminUser,
    AuditOut,
    CategoryIn,
    CategoryUpdate,
    ReasonIn,
    ResolveIn,
    RoleIn,
)
from app.services import admin as admin_service

router = APIRouter(prefix="/admin", tags=["administración"])


@router.get("/stats", response_model=AdminStats, summary="Métricas del panel")
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> AdminStats:
    return admin_service.stats(db)


# --- Reportes -------------------------------------------------------------------------------


@router.get("/reports", response_model=AdminPage[AdminReport], summary="Cola de reportes")
def reports(
    status_filter: ReportStatus | None = Query(ReportStatus.open, alias="status"),
    target_type: ReportTarget | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_reports(db, status_filter, target_type, page, page_size)


@router.patch("/reports/{report_id}", response_model=AdminReport, summary="Resolver un reporte")
def resolve_report(
    request: Request,
    report_id: int,
    data: ResolveIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminReport:
    return admin_service.resolve_report(db, admin, report_id, data, client_ip(request))


# --- Publicaciones --------------------------------------------------------------------------


@router.get("/listings", response_model=AdminPage[AdminListing], summary="Publicaciones")
def listings(
    status_filter: ListingStatus | None = Query(None, alias="status"),
    q: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_listings(db, status_filter, q, page, page_size)


@router.post(
    "/listings/{listing_id}/hide", response_model=AdminListing, summary="Ocultar publicación"
)
def hide_listing(
    request: Request,
    listing_id: int,
    data: ReasonIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminListing:
    listing = admin_service.hide_listing(db, admin, listing_id, data.reason, client_ip(request))
    return admin_service.admin_listing(listing)


@router.post(
    "/listings/{listing_id}/restore",
    response_model=AdminListing,
    summary="Restaurar publicación oculta",
)
def restore_listing(
    request: Request,
    listing_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminListing:
    listing = admin_service.restore_listing(db, admin, listing_id, client_ip(request))
    return admin_service.admin_listing(listing)


# --- Usuarios -------------------------------------------------------------------------------


@router.get("/users", response_model=AdminPage[AdminUser], summary="Usuarios")
def users(
    status_filter: UserStatus | None = Query(None, alias="status"),
    q: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_users(db, status_filter, q, page, page_size)


@router.post("/users/{user_id}/suspend", response_model=AdminUser, summary="Suspender")
def suspend_user(
    request: Request,
    user_id: int,
    data: ReasonIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUser:
    return admin_service.suspend_user(db, admin, user_id, data.reason, client_ip(request))


@router.post("/users/{user_id}/reactivate", response_model=AdminUser, summary="Reactivar")
def reactivate_user(
    request: Request,
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUser:
    return admin_service.reactivate_user(db, admin, user_id, client_ip(request))


@router.patch("/users/{user_id}/role", response_model=AdminUser, summary="Cambiar rol")
def set_role(
    request: Request,
    user_id: int,
    data: RoleIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUser:
    return admin_service.set_role(db, admin, user_id, data.role, client_ip(request))


# --- Reseñas --------------------------------------------------------------------------------


@router.post("/reviews/{review_id}/hide", response_model=AdminReview, summary="Ocultar reseña")
def hide_review(
    request: Request,
    review_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminReview:
    return admin_service.set_review_hidden(db, admin, review_id, True, client_ip(request))


@router.post("/reviews/{review_id}/restore", response_model=AdminReview, summary="Mostrar reseña")
def restore_review(
    request: Request,
    review_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminReview:
    return admin_service.set_review_hidden(db, admin, review_id, False, client_ip(request))


# --- Categorías -----------------------------------------------------------------------------


@router.get("/categories", response_model=list[AdminCategory], summary="Todas las categorías")
def categories(
    _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> list[AdminCategory]:
    return admin_service.list_categories(db)


@router.post(
    "/categories",
    response_model=AdminCategory,
    status_code=status.HTTP_201_CREATED,
    summary="Crear categoría",
)
def create_category(
    request: Request,
    data: CategoryIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCategory:
    return admin_service.create_category(db, admin, data, client_ip(request))


@router.patch(
    "/categories/{category_id}",
    response_model=AdminCategory,
    summary="Editar categoría (no se borran: se desactivan)",
)
def update_category(
    request: Request,
    category_id: int,
    data: CategoryUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCategory:
    return admin_service.update_category(db, admin, category_id, data, client_ip(request))


# --- Auditoría ------------------------------------------------------------------------------


@router.get("/audit-logs", response_model=AdminPage[AuditOut], summary="Registro de auditoría")
def audit_logs(
    action: str | None = Query(None, max_length=60),
    entity_type: str | None = Query(None, max_length=30),
    actor_id: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=48),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_audit(db, action, entity_type, actor_id, page, page_size)
