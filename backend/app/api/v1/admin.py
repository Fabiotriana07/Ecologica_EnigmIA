from typing import Any

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import client_ip, require_admin
from app.core.database import get_db
from app.core.errors import NotFound
from app.core.rate_limit import limiter, user_key
from app.models.chat import ConversationStatus
from app.models.product import ProductStatus
from app.models.shop import OrderStatus
from app.models.user import User, UserStatus
from app.schemas.admin import (
    AdminCategory,
    AdminCustomer,
    AdminOrderRow,
    AdminPage,
    AdminReview,
    AdminStats,
    AuditOut,
    CategoryIn,
    CategoryUpdate,
    NoteIn,
    OrderCounts,
    ReasonIn,
    RoleIn,
    ShipIn,
    ShippingRateIn,
    ShippingRateOut,
)
from app.schemas.chat import ConversationPage, ConversationSummary, MessageIn, MessageOut
from app.schemas.marketing import AdminBanner, BannerIn, SubscriberOut
from app.schemas.product import (
    AdminProduct,
    AdminProductPage,
    ImageOrderIn,
    ImageOut,
    ProductCreate,
    ProductUpdate,
    StockIn,
)
from app.schemas.shop import OrderDetail
from app.services import admin as admin_service
from app.services import chat
from app.services import marketing as marketing_service
from app.services import orders as order_service
from app.services import products as product_service
from app.services import reviews as review_service
from app.services import shipping as shipping_service
from app.services.catalog import city_out

router = APIRouter(prefix="/admin", tags=["panel"])


@router.get("/stats", response_model=AdminStats, summary="Métricas de ventas")
def stats(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> AdminStats:
    return admin_service.stats(db)


# --- Productos --------------------------------------------------------------------------------


@router.get("/products", response_model=AdminProductPage, summary="Productos")
def products(
    status_filter: ProductStatus | None = Query(None, alias="status"),
    q: str | None = Query(None, max_length=80),
    low_stock: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProductPage:
    return product_service.list_products(
        db, status=status_filter, q=q, low_stock=low_stock, page=page, page_size=page_size
    )


@router.post(
    "/products",
    response_model=AdminProduct,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un producto (borrador)",
)
def create_product(
    request: Request,
    data: ProductCreate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProduct:
    product = product_service.create_draft(db, admin, data, client_ip(request))
    return product_service.admin_view(product)


@router.get("/products/{product_id}", response_model=AdminProduct, summary="Un producto")
def get_product(
    product_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> AdminProduct:
    return product_service.admin_view(product_service.get_product(db, product_id))


@router.patch("/products/{product_id}", response_model=AdminProduct, summary="Editar")
def update_product(
    request: Request,
    product_id: int,
    data: ProductUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProduct:
    product = product_service.update_product(db, admin, product_id, data, client_ip(request))
    return product_service.admin_view(product)


@router.put("/products/{product_id}/stock", response_model=AdminProduct, summary="Inventario")
def set_stock(
    request: Request,
    product_id: int,
    data: StockIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProduct:
    product = product_service.set_stock(db, admin, product_id, data.stock, client_ip(request))
    return product_service.admin_view(product)


@router.post("/products/{product_id}/publish", response_model=AdminProduct, summary="Publicar")
def publish(
    request: Request,
    product_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProduct:
    product = product_service.publish(db, admin, product_id, client_ip(request))
    return product_service.admin_view(product)


@router.post("/products/{product_id}/archive", response_model=AdminProduct, summary="Archivar")
def archive(
    request: Request,
    product_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminProduct:
    product = product_service.archive(db, admin, product_id, client_ip(request))
    return product_service.admin_view(product)


@router.post(
    "/products/{product_id}/images",
    response_model=ImageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Subir una foto (JPG, PNG o WebP)",
)
@limiter.limit("60/minute", key_func=user_key)
def upload_image(
    request: Request,
    product_id: int,
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ImageOut:
    image = product_service.add_image(db, admin, product_id, file.file, client_ip(request))
    return product_service.image_out(image)


@router.delete(
    "/products/{product_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Borrar una foto",
)
def delete_image(
    product_id: int,
    image_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    product_service.delete_image(db, admin, product_id, image_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/products/{product_id}/images/order",
    response_model=list[ImageOut],
    summary="Reordenar fotos (la primera es la portada)",
)
def reorder_images(
    product_id: int,
    data: ImageOrderIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[ImageOut]:
    images = product_service.reorder_images(db, admin, product_id, data.image_ids)
    return [product_service.image_out(i) for i in images]


# --- Pedidos ----------------------------------------------------------------------------------


@router.get("/orders", response_model=AdminPage[AdminOrderRow], summary="Pedidos")
def orders(
    status_filter: OrderStatus | None = Query(None, alias="status"),
    needs_review: bool = False,
    q: str | None = Query(None, max_length=80),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_orders(
        db, status=status_filter, needs_review=needs_review, q=q, page=page, page_size=page_size
    )


@router.get("/orders/counts", response_model=OrderCounts, summary="Pedidos por estado")
def order_counts(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> OrderCounts:
    stats = admin_service.stats(db)
    return OrderCounts(counts=stats.status_counts, needs_review=stats.needs_review)


@router.get("/orders/{code}", response_model=OrderDetail, summary="Detalle completo")
def order_detail(
    code: str, _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> OrderDetail:
    return order_service.detail(db, order_service.get_order_by_code(db, code), staff=True)


@router.post("/orders/{code}/prepare", response_model=OrderDetail, summary="Alistar")
def prepare(
    request: Request, code: str, admin: User = Depends(require_admin), db: Session = Depends(get_db)
) -> OrderDetail:
    order = order_service.mark_preparing(db, admin, code, client_ip(request))
    return order_service.detail(db, order, staff=True)


@router.post("/orders/{code}/ship", response_model=OrderDetail, summary="Enviar")
def ship(
    request: Request,
    code: str,
    data: ShipIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = order_service.mark_shipped(
        db,
        admin,
        code,
        carrier=data.carrier,
        tracking_number=data.tracking_number,
        tracking_url=data.tracking_url,
        ip=client_ip(request),
    )
    return order_service.detail(db, order, staff=True)


@router.post("/orders/{code}/deliver", response_model=OrderDetail, summary="Marcar entregado")
def deliver(
    request: Request, code: str, admin: User = Depends(require_admin), db: Session = Depends(get_db)
) -> OrderDetail:
    order = order_service.mark_delivered(db, admin, code, client_ip(request))
    return order_service.detail(db, order, staff=True)


@router.post("/orders/{code}/cancel", response_model=OrderDetail, summary="Cancelar")
def cancel(
    request: Request,
    code: str,
    data: ReasonIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = order_service.cancel_by_admin(db, admin, code, data.reason, client_ip(request))
    return order_service.detail(db, order, staff=True)


@router.post("/orders/{code}/notes", response_model=OrderDetail, summary="Nota interna")
def add_note(
    request: Request,
    code: str,
    data: NoteIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = order_service.add_note(db, admin, code, data.note, client_ip(request))
    return order_service.detail(db, order, staff=True)


@router.post("/orders/{code}/resolve-review", response_model=OrderDetail, summary="Cerrar revisión")
def resolve_review(
    request: Request,
    code: str,
    data: NoteIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = order_service.resolve_review_flag(db, admin, code, data.note, client_ip(request))
    return order_service.detail(db, order, staff=True)


# --- Clientes ---------------------------------------------------------------------------------


@router.get("/customers", response_model=AdminPage[AdminCustomer], summary="Clientes y equipo")
def customers(
    status_filter: UserStatus | None = Query(None, alias="status"),
    q: str | None = Query(None, max_length=80),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_users(db, status_filter, q, page, page_size)


@router.get(
    "/customers/{user_id}/orders", response_model=list[AdminOrderRow], summary="Sus pedidos"
)
def customer_orders(
    user_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> list[AdminOrderRow]:
    return admin_service.customer_orders(db, user_id)


@router.post("/customers/{user_id}/suspend", response_model=AdminCustomer, summary="Suspender")
def suspend(
    request: Request,
    user_id: int,
    data: ReasonIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCustomer:
    return admin_service.suspend_user(db, admin, user_id, data.reason, client_ip(request))


@router.post("/customers/{user_id}/reactivate", response_model=AdminCustomer, summary="Reactivar")
def reactivate(
    request: Request,
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCustomer:
    return admin_service.reactivate_user(db, admin, user_id, client_ip(request))


@router.patch("/customers/{user_id}/role", response_model=AdminCustomer, summary="Cambiar rol")
def set_role(
    request: Request,
    user_id: int,
    data: RoleIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCustomer:
    return admin_service.set_role(db, admin, user_id, data.role, client_ip(request))


# --- Envíos -----------------------------------------------------------------------------------


def _rate_out(rate: Any) -> ShippingRateOut:
    return ShippingRateOut(
        id=rate.id,
        city=city_out(rate.city),
        price=rate.price,
        days_min=rate.days_min,
        days_max=rate.days_max,
        is_active=rate.is_active,
    )


@router.get("/shipping-rates", response_model=list[ShippingRateOut], summary="Tarifas de envío")
def shipping_rates(
    _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> list[ShippingRateOut]:
    return [_rate_out(r) for r in shipping_service.list_rates(db)]


@router.put("/shipping-rates", response_model=ShippingRateOut, summary="Crear o editar tarifa")
def upsert_rate(
    request: Request,
    data: ShippingRateIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ShippingRateOut:
    if data.days_max < data.days_min:
        from app.core.errors import ValidationFailed

        raise ValidationFailed(fields={"days_max": "Debe ser mayor o igual a los días mínimos."})
    rate = shipping_service.upsert_rate(db, admin, **data.model_dump(), ip=client_ip(request))
    return _rate_out(rate)


@router.delete(
    "/shipping-rates/{rate_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Borrar tarifa"
)
def delete_rate(
    request: Request,
    rate_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    shipping_service.delete_rate(db, admin, rate_id, client_ip(request))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Mensajes ---------------------------------------------------------------------------------


@router.get("/conversations", response_model=ConversationPage, summary="Bandeja de mensajes")
def inbox(
    status_filter: ConversationStatus | None = Query(None, alias="status"),
    unread: bool = False,
    q: str | None = Query(None, max_length=80),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ConversationPage:
    return chat.staff_inbox(
        db, status=status_filter, unread_only=unread, q=q, page=page, page_size=page_size
    )


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationSummary,
    summary="Una conversación",
)
def conversation(
    conversation_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> ConversationSummary:
    return chat.summary(chat.get_conversation(db, conversation_id), staff=True)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[MessageOut],
    summary="Mensajes",
)
def conversation_messages(
    conversation_id: int,
    before_id: int | None = None,
    after_id: int | None = None,
    limit: int = Query(30, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[MessageOut]:
    conv = chat.get_conversation(db, conversation_id)
    found = chat.list_messages(db, conv, before_id, after_id, limit)
    return [chat.message_out(m, admin) for m in found]


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Responder",
)
def reply(
    conversation_id: int,
    data: MessageIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> MessageOut:
    return chat.message_out(chat.staff_reply(db, admin, conversation_id, data.body), admin)


@router.post(
    "/conversations/{conversation_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Marcar leída",
)
def conversation_read(
    conversation_id: int, _: User = Depends(require_admin), db: Session = Depends(get_db)
) -> Response:
    chat.mark_read_staff(db, conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/conversations/{conversation_id}/status",
    response_model=ConversationSummary,
    summary="Cerrar o reabrir",
)
def conversation_status(
    request: Request,
    conversation_id: int,
    new_status: ConversationStatus = Query(..., alias="value"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> ConversationSummary:
    conv = chat.set_status(db, admin, conversation_id, new_status, client_ip(request))
    return chat.summary(conv, staff=True)


# --- Reseñas ----------------------------------------------------------------------------------


@router.get("/reviews", response_model=AdminPage[AdminReview], summary="Reseñas")
def reviews(
    hidden: bool | None = None,
    rating: int | None = Query(None, ge=1, le=5),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return admin_service.list_reviews(
        db, hidden=hidden, rating=rating, page=page, page_size=page_size
    )


@router.post("/reviews/{review_id}/hide", response_model=AdminReview, summary="Ocultar reseña")
def hide_review(
    request: Request,
    review_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminReview:
    review = review_service.set_hidden(db, admin, review_id, True, client_ip(request))
    return admin_service.admin_review(review)


@router.post("/reviews/{review_id}/restore", response_model=AdminReview, summary="Mostrar")
def restore_review(
    request: Request,
    review_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminReview:
    review = review_service.set_hidden(db, admin, review_id, False, client_ip(request))
    return admin_service.admin_review(review)


# --- Banners y boletín ------------------------------------------------------------------------


@router.get("/banners", response_model=list[AdminBanner], summary="Banners del inicio")
def banners(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> list[AdminBanner]:
    return [marketing_service.admin_banner(b) for b in marketing_service.list_banners(db)]


@router.post(
    "/banners",
    response_model=AdminBanner,
    status_code=status.HTTP_201_CREATED,
    summary="Crear banner",
)
def create_banner(
    request: Request,
    data: BannerIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminBanner:
    banner = marketing_service.create_banner(db, admin, data, client_ip(request))
    return marketing_service.admin_banner(banner)


@router.put("/banners/{banner_id}", response_model=AdminBanner, summary="Editar banner")
def update_banner(
    request: Request,
    banner_id: int,
    data: BannerIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminBanner:
    banner = marketing_service.update_banner(db, admin, banner_id, data, client_ip(request))
    return marketing_service.admin_banner(banner)


@router.post(
    "/banners/{banner_id}/image", response_model=AdminBanner, summary="Subir imagen del banner"
)
@limiter.limit("30/minute", key_func=user_key)
def upload_banner_image(
    request: Request,
    banner_id: int,
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminBanner:
    banner = marketing_service.set_banner_image(db, admin, banner_id, file.file, client_ip(request))
    return marketing_service.admin_banner(banner)


@router.delete(
    "/banners/{banner_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Borrar banner"
)
def delete_banner(
    request: Request,
    banner_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    marketing_service.delete_banner(db, admin, banner_id, client_ip(request))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/newsletter", response_model=AdminPage[SubscriberOut], summary="Suscriptores del boletín"
)
def newsletter(
    q: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=48),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return marketing_service.list_subscribers(db, q, page, page_size)


@router.get("/newsletter.csv", summary="Exportar suscriptores (CSV)")
def newsletter_csv(_: User = Depends(require_admin), db: Session = Depends(get_db)) -> Response:
    # BOM para que Excel abra bien las tildes.
    body = "\ufeff" + marketing_service.subscribers_csv(db)
    return Response(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="boletin.csv"'},
    )


@router.delete(
    "/newsletter/{subscriber_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Borrar un suscriptor",
)
def delete_subscriber(
    request: Request,
    subscriber_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    marketing_service.delete_subscriber(db, admin, subscriber_id, client_ip(request))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Categorías -------------------------------------------------------------------------------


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


@router.patch("/categories/{category_id}", response_model=AdminCategory, summary="Editar categoría")
def update_category(
    request: Request,
    category_id: int,
    data: CategoryUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminCategory:
    return admin_service.update_category(db, admin, category_id, data, client_ip(request))


# --- Auditoría --------------------------------------------------------------------------------


@router.get("/audit-logs", response_model=AdminPage[AuditOut], summary="Registro de auditoría")
def audit_logs(
    action: str | None = Query(None, max_length=60),
    entity_type: str | None = Query(None, max_length=30),
    actor_id: int | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if page > 1000:
        raise NotFound()
    return admin_service.list_audit(db, action, entity_type, actor_id, page, page_size)
