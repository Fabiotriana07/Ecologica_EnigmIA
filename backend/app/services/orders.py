"""Pedidos: cotización, compra con reserva de inventario, estados y rastreo (V2.4)."""

import math
import secrets
from collections import OrderedDict
from collections.abc import Callable
from datetime import timedelta

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import InvalidStateTransition, NotFound, ValidationFailed
from app.email.sender import send_email
from app.email.templates import order_email
from app.models.product import Product, ProductStatus
from app.models.review import Review
from app.models.shop import (
    Order,
    OrderEvent,
    OrderItem,
    OrderStatus,
    Payment,
    PaymentProvider,
    PaymentStatus,
)
from app.models.user import User, UserRole, UserStatus
from app.schemas.shop import (
    CartLineIn,
    MyReviewOut,
    OrderAddressOut,
    OrderCreate,
    OrderDetail,
    OrderEventOut,
    OrderItemOut,
    OrderPage,
    OrderSummary,
    PaymentOut,
    QuoteLine,
    QuoteOut,
    TrackOut,
)
from app.services import audit, notifications, shipping
from app.services.pagination import paginate
from app.services.products import cover_out
from app.utils.money import format_cop

ST = OrderStatus
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
STATUS_TEXT = {
    ST.pending_payment: "pendiente de pago",
    ST.paid: "pagado",
    ST.preparing: "en preparación",
    ST.shipped: "enviado",
    ST.delivered: "entregado",
    ST.cancelled: "cancelado",
}

Mail = Callable[[], None]

PAYMENT_METHODS = {
    "CARD": "tarjeta",
    "PSE": "PSE",
    "NEQUI": "Nequi",
    "BANCOLOMBIA_TRANSFER": "Botón Bancolombia",
    "BANCOLOMBIA_QR": "QR Bancolombia",
    "DAVIPLATA": "Daviplata",
    "PCOL": "Puntos Colombia",
    "SIMULADO": "pago simulado",
}


def order_link(order: Order) -> str:
    return f"/cuenta/pedidos/{order.code}"


# --- Carrito ----------------------------------------------------------------------------------


def _merge(items: list[CartLineIn]) -> "OrderedDict[int, int]":
    merged: OrderedDict[int, int] = OrderedDict()
    for line in items:
        merged[line.product_id] = merged.get(line.product_id, 0) + line.quantity
    return merged


def _line_issue(product: Product | None, quantity: int) -> tuple[str | None, int]:
    """(problema, unidades máximas) de una línea del carrito."""
    if product is None or product.status != ProductStatus.active or product.price is None:
        return "Este producto ya no está disponible.", 0
    available = min(product.stock, settings.max_quantity_per_item)
    if available == 0:
        return "Se agotó.", 0
    if quantity > available:
        if available < settings.max_quantity_per_item and available == product.stock:
            return f"Solo quedan {available} unidades.", available
        return f"Máximo {available} unidades por pedido.", available
    return None, available


def quote(db: Session, items: list[CartLineIn], city_id: int | None) -> QuoteOut:
    merged = _merge(items)
    products = {
        p.id: p
        for p in db.scalars(
            select(Product).where(Product.id.in_(merged)).options(selectinload(Product.images))
        ).unique()
    }
    lines: list[QuoteLine] = []
    issues: list[str] = []
    subtotal = count = 0
    for product_id, quantity in merged.items():
        product = products.get(product_id)
        issue, available = _line_issue(product, quantity)
        if product is None:
            issues.append("Un producto de tu carrito ya no existe.")
            continue
        price = product.price or 0
        lines.append(
            QuoteLine(
                product_id=product.id,
                slug=product.slug,
                title=product.title or "Producto",
                cover=cover_out(product),
                unit_price=price,
                compare_at_price=product.compare_at_price,
                quantity=quantity,
                line_total=price * quantity,
                max_quantity=available,
                issue=issue,
            )
        )
        if issue:
            issues.append(f"«{product.title}»: {issue}")
        else:
            subtotal += price * quantity
            count += quantity
    if len(merged) > settings.max_lines_per_order:
        issues.append(f"Un pedido puede tener máximo {settings.max_lines_per_order} productos.")

    rate = shipping.active_rate(db, city_id)
    shipping_available = None if city_id is None else rate is not None
    if city_id is not None and rate is None:
        issues.append("Por ahora no hacemos envíos a esa ciudad.")
    shipping_cost = rate.price if rate else 0
    return QuoteOut(
        lines=lines,
        subtotal=subtotal,
        shipping=shipping.option(rate),
        shipping_available=shipping_available,
        total=subtotal + (shipping_cost if count else 0),
        item_count=count,
        can_checkout=bool(count) and not issues,
        issues=issues,
    )


# --- Crear pedido ------------------------------------------------------------------------------


def _new_code(db: Session) -> str:
    for _ in range(20):
        code = "EC-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if db.scalar(select(Order.id).where(Order.code == code)) is None:
            return code
    raise RuntimeError("No se pudo generar un código de pedido único")


def _reserve(db: Session, product_id: int, quantity: int) -> bool:
    """Descuenta inventario solo si alcanza (atómico: evita vender dos veces la última unidad)."""
    result = db.execute(
        update(Product)
        .where(
            Product.id == product_id,
            Product.status == ProductStatus.active,
            Product.stock >= quantity,
        )
        .values(stock=Product.stock - quantity, updated_at=Product.updated_at)
        .execution_options(synchronize_session=False)
    )
    return bool(getattr(result, "rowcount", 0))


def _restock(db: Session, order: Order) -> None:
    for item in order.items:
        if item.product_id is None:
            continue
        db.execute(
            update(Product)
            .where(Product.id == item.product_id)
            .values(stock=Product.stock + item.quantity, updated_at=Product.updated_at)
            .execution_options(synchronize_session=False)
        )


def add_event(
    db: Session,
    order: Order,
    type_: str,
    message: str,
    *,
    visible: bool = True,
    actor: User | None = None,
) -> None:
    order.events.append(
        OrderEvent(
            type=type_,
            message=message,
            visible_to_customer=visible,
            actor_id=actor.id if actor else None,
        )
    )


def new_payment(order: Order) -> Payment:
    attempt = len(order.payments) + 1
    payment = Payment(
        provider=PaymentProvider(settings.payment_provider),
        reference=f"{order.code}-{attempt}",
        amount=order.total,
        status=PaymentStatus.pending,
    )
    order.payments.append(payment)
    return payment


def create_order(db: Session, user: User, data: OrderCreate) -> tuple[Order, Payment]:
    address = shipping.get_owned_address(db, user, data.address_id)
    rate = shipping.active_rate(db, address.city_id)
    if rate is None:
        raise ValidationFailed(
            fields={"address_id": f"Por ahora no hacemos envíos a {address.city.name}."}
        )
    merged = _merge(data.items)
    if len(merged) > settings.max_lines_per_order:
        raise ValidationFailed(
            f"Un pedido puede tener máximo {settings.max_lines_per_order} productos."
        )

    lines: list[tuple[Product, int]] = []
    errors: dict[str, str] = {}
    for product_id, quantity in merged.items():
        product = db.get(Product, product_id)
        issue, _ = _line_issue(product, quantity)
        if issue or product is None:
            errors[f"items.{product_id}"] = issue or "Este producto ya no está disponible."
            continue
        lines.append((product, quantity))
    if errors:
        raise ValidationFailed("Revisa tu carrito: algo cambió.", fields=errors)

    for product, quantity in lines:
        if not _reserve(db, product.id, quantity):
            db.rollback()
            raise ValidationFailed(
                "Revisa tu carrito: algo cambió.",
                fields={f"items.{product.id}": "Alguien se llevó las últimas unidades."},
            )

    subtotal = sum((p.price or 0) * q for p, q in lines)
    now = utcnow()
    order = Order(
        code=_new_code(db),
        user_id=user.id,
        status=ST.pending_payment,
        subtotal=subtotal,
        shipping_cost=rate.price,
        total=subtotal + rate.price,
        item_count=sum(q for _, q in lines),
        recipient_name=address.recipient_name,
        phone=address.phone,
        city_id=address.city_id,
        city_name=address.city.name,
        department_name=address.city.department.name,
        address_line=address.address_line,
        address_extra=address.address_extra,
        neighborhood=address.neighborhood,
        address_notes=address.notes,
        customer_note=data.customer_note,
        payment_expires_at=now + timedelta(minutes=settings.order_payment_minutes),
    )
    for product, quantity in lines:
        price = product.price or 0
        order.items.append(
            OrderItem(
                product_id=product.id,
                title=product.title or "Producto",
                sku=product.sku,
                image_key=product.cover.key if product.cover else None,
                condition=str(product.condition) if product.condition else None,
                unit_price=price,
                quantity=quantity,
                line_total=price * quantity,
            )
        )
    add_event(db, order, "created", "Recibimos tu pedido. Falta el pago para confirmarlo.")
    db.add(order)
    payment = new_payment(order)
    db.commit()
    db.refresh(order)
    return order, payment


# --- Vistas ------------------------------------------------------------------------------------


def get_customer_order(db: Session, user: User, code: str) -> Order:
    order = db.scalar(select(Order).where(Order.code == code.strip().upper()))
    if order is None or order.user_id != user.id:
        raise NotFound("No encontramos ese pedido.")
    return order


def get_order_by_code(db: Session, code: str) -> Order:
    order = db.scalar(select(Order).where(Order.code == code.strip().upper()))
    if order is None:
        raise NotFound("No encontramos ese pedido.")
    return order


def can_pay(order: Order) -> bool:
    return (
        order.status == ST.pending_payment
        and order.payment_expires_at is not None
        and order.payment_expires_at > utcnow()
        and not any(p.status == PaymentStatus.approved for p in order.payments)
    )


def summary(order: Order) -> OrderSummary:
    first = order.items[0] if order.items else None
    return OrderSummary(
        code=order.code,
        status=order.status,
        total=order.total,
        item_count=order.item_count,
        first_item_title=first.title if first else "",
        cover=first.image_url("sm") if first else None,
        created_at=order.created_at,
        paid_at=order.paid_at,
        shipped_at=order.shipped_at,
        delivered_at=order.delivered_at,
        payment_expires_at=order.payment_expires_at if order.status == ST.pending_payment else None,
    )


def detail(db: Session, order: Order, *, staff: bool = False) -> OrderDetail:
    reviews = {
        r.order_item_id: r
        for r in db.scalars(
            select(Review).where(Review.order_item_id.in_([i.id for i in order.items]))
        )
    }
    items = []
    for item in order.items:
        review = reviews.get(item.id)
        items.append(
            OrderItemOut(
                id=item.id,
                product_id=item.product_id,
                slug=item.product.slug if item.product else None,
                title=item.title,
                image=item.image_url("sm"),
                condition=item.condition,
                unit_price=item.unit_price,
                quantity=item.quantity,
                line_total=item.line_total,
                can_review=order.status == ST.delivered
                and review is None
                and item.product_id is not None,
                review=MyReviewOut.model_validate(review, from_attributes=True) if review else None,
            )
        )
    base = summary(order)
    return OrderDetail(
        **base.model_dump(),
        subtotal=order.subtotal,
        shipping_cost=order.shipping_cost,
        items=items,
        address=OrderAddressOut(
            recipient_name=order.recipient_name,
            phone=order.phone,
            city_name=order.city_name,
            department_name=order.department_name,
            address_line=order.address_line,
            address_extra=order.address_extra,
            neighborhood=order.neighborhood,
            notes=order.address_notes,
        ),
        customer_note=order.customer_note,
        events=[
            OrderEventOut(id=e.id, type=e.type, message=e.message, created_at=e.created_at)
            for e in order.events
            if staff or e.visible_to_customer
        ],
        payments=[
            PaymentOut(
                reference=p.reference,
                provider=str(p.provider),
                status=p.status,
                payment_method=p.payment_method,
                created_at=p.created_at,
            )
            for p in order.payments
        ],
        carrier=order.carrier,
        tracking_number=order.tracking_number,
        tracking_url=order.tracking_url,
        cancel_reason=order.cancel_reason,
        cancelled_at=order.cancelled_at,
        can_pay=can_pay(order),
        can_cancel=order.status == ST.pending_payment,
        needs_review=order.needs_review if staff else False,
    )


def my_orders(db: Session, user: User, page: int, page_size: int) -> OrderPage:
    stmt = (
        select(Order)
        .where(Order.user_id == user.id)
        .options(selectinload(Order.items))
        .order_by(Order.created_at.desc(), Order.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return OrderPage(
        items=[summary(o) for o in items], total=total, page=page, page_size=page_size, pages=pages
    )


def track(db: Session, code: str, email: str) -> TrackOut:
    order = db.scalar(select(Order).where(Order.code == code.strip().upper()))
    # Mismo mensaje si no existe o si el correo no coincide: no revela pedidos ajenos.
    if order is None or order.user.email.lower() != email.strip().lower():
        raise NotFound("No encontramos un pedido con ese código y ese correo.")
    return TrackOut(
        code=order.code,
        status=order.status,
        created_at=order.created_at,
        item_count=order.item_count,
        city_name=order.city_name,
        events=[
            OrderEventOut(id=e.id, type=e.type, message=e.message, created_at=e.created_at)
            for e in order.events
            if e.visible_to_customer
        ],
        carrier=order.carrier,
        tracking_number=order.tracking_number,
        tracking_url=order.tracking_url,
    )


# --- Cambios de estado -------------------------------------------------------------------------


def _mail(order: Order, kind: str, **kwargs: str) -> Mail:
    to, name, code = order.user.email, order.user.display_name, order.code
    return lambda: send_email(order_email(to, name, kind, code, **kwargs))


def _notify_customer(db: Session, order: Order, type_: str, title: str, body: str) -> None:
    notifications.notify(
        db, order.user_id, type_, title, body, order_link(order), order_code=order.code
    )


def notify_staff(db: Session, type_: str, title: str, body: str, link: str) -> None:
    admins = db.scalars(
        select(User.id).where(User.role == UserRole.admin, User.status == UserStatus.active)
    )
    for admin_id in admins:
        notifications.notify(db, admin_id, type_, title, body, link)


def _set_paid(db: Session, order: Order, payment: Payment) -> Mail:
    now = utcnow()
    order.status = ST.paid
    order.paid_at = now
    order.payment_expires_at = None
    for item in order.items:
        if item.product_id is not None:
            db.execute(
                update(Product)
                .where(Product.id == item.product_id)
                .values(
                    sold_count=Product.sold_count + item.quantity, updated_at=Product.updated_at
                )
                .execution_options(synchronize_session=False)
            )
    label = PAYMENT_METHODS.get(payment.payment_method or "", payment.payment_method)
    method = f" con {label}" if label else ""
    add_event(db, order, "paid", f"Pago aprobado{method}. Tu pedido está confirmado.")
    _notify_customer(
        db, order, "order_paid", "¡Recibimos tu pago!", f"Tu pedido {order.code} está confirmado."
    )
    notify_staff(
        db,
        "new_order",
        f"Nuevo pedido {order.code}",
        f"{format_cop(order.total)} · {order.city_name}",
        f"/admin/pedidos/{order.code}",
    )
    return _mail(order, "paid", city=order.city_name)


def on_payment_approved(db: Session, payment: Payment) -> list[Mail]:
    order = payment.order
    if order.status == ST.pending_payment:
        return [_set_paid(db, order, payment)]
    if order.status == ST.cancelled and order.paid_at is None:
        # Llegó el pago después de cancelar (p. ej. venció el plazo). Si hay inventario, sigue.
        reserved: list[OrderItem] = []
        for item in order.items:
            if item.product_id is None or not _reserve(db, item.product_id, item.quantity):
                break
            reserved.append(item)
        if len(reserved) == len(order.items):
            order.cancelled_at = None
            order.cancel_reason = None
            add_event(db, order, "reactivated", "Recibimos tu pago después del plazo.")
            return [_set_paid(db, order, payment)]
        for item in reserved:  # devolver lo que alcanzó a reservarse
            if item.product_id is not None:
                db.execute(
                    update(Product)
                    .where(Product.id == item.product_id)
                    .values(stock=Product.stock + item.quantity, updated_at=Product.updated_at)
                    .execution_options(synchronize_session=False)
                )
    # Cancelado sin inventario o pago duplicado: el equipo debe revisar y reembolsar.
    order.needs_review = True
    add_event(
        db,
        order,
        "payment_review",
        f"Pago aprobado ({payment.reference}) para un pedido {STATUS_TEXT[order.status]}. "
        "Revisar y reembolsar si corresponde.",
        visible=False,
    )
    notify_staff(
        db,
        "payment_review",
        f"Revisar pago del pedido {order.code}",
        "Llegó un pago que no se pudo aplicar. Puede requerir reembolso.",
        f"/admin/pedidos/{order.code}",
    )
    return []


def on_payment_failed(db: Session, payment: Payment) -> None:
    order = payment.order
    if order.status != ST.pending_payment:
        return
    add_event(db, order, "payment_failed", "El pago no se completó. Puedes intentarlo de nuevo.")
    _notify_customer(
        db,
        order,
        "payment_failed",
        "Tu pago no se completó",
        f"Puedes intentarlo de nuevo antes de que venza el pedido {order.code}.",
    )


def cancel(
    db: Session, order: Order, reason: str, *, actor: User | None, by_customer: bool = False
) -> list[Mail]:
    if order.status not in {ST.pending_payment, ST.paid, ST.preparing}:
        raise InvalidStateTransition(f"No se puede cancelar un pedido {STATUS_TEXT[order.status]}.")
    was_paid = order.status != ST.pending_payment
    order.status = ST.cancelled
    order.cancelled_at = utcnow()
    order.cancel_reason = reason
    order.payment_expires_at = None
    _restock(db, order)
    add_event(db, order, "cancelled", f"Pedido cancelado. {reason}", actor=actor)
    if was_paid:
        order.needs_review = True
        add_event(
            db,
            order,
            "refund_pending",
            "Pedido pagado y cancelado: hacer el reembolso en la pasarela.",
            visible=False,
            actor=actor,
        )
    if not by_customer:
        _notify_customer(db, order, "order_cancelled", f"Cancelamos tu pedido {order.code}", reason)
    return [_mail(order, "cancelled", reason=reason)] if was_paid or not by_customer else []


def cancel_by_customer(db: Session, user: User, code: str) -> Order:
    order = get_customer_order(db, user, code)
    if order.status != ST.pending_payment:
        raise InvalidStateTransition("Este pedido ya no se puede cancelar desde aquí. Escríbenos.")
    cancel(db, order, "Lo cancelaste antes de pagar.", actor=user, by_customer=True)
    db.commit()
    db.refresh(order)
    return order


def expire_unpaid_orders(db: Session) -> int:
    """Tarea programada: cancela los pedidos sin pago vencidos y devuelve el inventario."""
    overdue = list(
        db.scalars(
            select(Order).where(
                Order.status == ST.pending_payment, Order.payment_expires_at <= utcnow()
            )
        )
    )
    mails: list[Mail] = []
    for order in overdue:
        if any(p.status == PaymentStatus.approved for p in order.payments):
            continue
        mails += cancel(db, order, "No recibimos el pago a tiempo.", actor=None)
    db.commit()
    for send in mails:
        send()
    return len(overdue)


# --- Acciones del equipo -----------------------------------------------------------------------


def _require(order: Order, allowed: set[OrderStatus], action: str) -> None:
    if order.status not in allowed:
        raise InvalidStateTransition(f"No se puede {action} un pedido {STATUS_TEXT[order.status]}.")


def mark_preparing(db: Session, admin: User, code: str, ip: str | None) -> Order:
    order = get_order_by_code(db, code)
    _require(order, {ST.paid}, "alistar")
    order.status = ST.preparing
    add_event(db, order, "preparing", "Estamos alistando tu pedido.", actor=admin)
    _notify_customer(db, order, "order_preparing", "Estamos alistando tu pedido", order.code)
    audit.record(db, admin, "order.preparing", "order", order.id, ip, code=order.code)
    db.commit()
    db.refresh(order)
    return order


def mark_shipped(
    db: Session,
    admin: User,
    code: str,
    *,
    carrier: str | None,
    tracking_number: str | None,
    tracking_url: str | None,
    ip: str | None,
) -> Order:
    order = get_order_by_code(db, code)
    _require(order, {ST.paid, ST.preparing}, "enviar")
    order.status = ST.shipped
    order.shipped_at = utcnow()
    order.carrier = carrier
    order.tracking_number = tracking_number
    order.tracking_url = tracking_url
    guide = ""
    if carrier or tracking_number:
        guide = f" Va con {carrier or 'la transportadora'}" + (
            f", guía {tracking_number}." if tracking_number else "."
        )
    add_event(db, order, "shipped", f"Tu pedido salió hacia {order.city_name}.{guide}", actor=admin)
    _notify_customer(
        db, order, "order_shipped", "Tu pedido va en camino", f"{order.code}.{guide}".strip()
    )
    audit.record(db, admin, "order.shipped", "order", order.id, ip, code=order.code)
    db.commit()
    db.refresh(order)
    _mail(order, "shipped", tracking=guide)()
    return order


def mark_delivered(db: Session, admin: User, code: str, ip: str | None) -> Order:
    from app.services.storefront import clear_impact_cache

    order = get_order_by_code(db, code)
    _require(order, {ST.shipped}, "marcar como entregado")
    order.status = ST.delivered
    order.delivered_at = utcnow()
    add_event(db, order, "delivered", "Entregamos tu pedido. ¡Gracias por tu compra!", actor=admin)
    _notify_customer(
        db,
        order,
        "order_delivered",
        "Tu pedido fue entregado",
        "Cuéntanos cómo te fue: califica tus productos.",
    )
    audit.record(db, admin, "order.delivered", "order", order.id, ip, code=order.code)
    db.commit()
    db.refresh(order)
    clear_impact_cache()
    _mail(order, "delivered")()
    return order


def cancel_by_admin(db: Session, admin: User, code: str, reason: str, ip: str | None) -> Order:
    order = get_order_by_code(db, code)
    mails = cancel(db, order, reason, actor=admin)
    audit.record(db, admin, "order.cancel", "order", order.id, ip, code=order.code, reason=reason)
    db.commit()
    db.refresh(order)
    for send in mails:
        send()
    return order


def add_note(db: Session, admin: User, code: str, note: str, ip: str | None) -> Order:
    order = get_order_by_code(db, code)
    add_event(db, order, "note", note, visible=False, actor=admin)
    audit.record(db, admin, "order.note", "order", order.id, ip, code=order.code)
    db.commit()
    db.refresh(order)
    return order


def resolve_review_flag(db: Session, admin: User, code: str, note: str, ip: str | None) -> Order:
    order = get_order_by_code(db, code)
    order.needs_review = False
    add_event(db, order, "review_resolved", f"Revisión cerrada: {note}", visible=False, actor=admin)
    audit.record(db, admin, "order.review_resolved", "order", order.id, ip, code=order.code)
    db.commit()
    db.refresh(order)
    return order


def count_by_status(db: Session) -> dict[str, int]:
    counts = dict.fromkeys((s.value for s in ST), 0)
    for status, n in db.execute(select(Order.status, func.count()).group_by(Order.status)):
        counts[str(status)] = n
    return counts


def pages_for(total: int, page_size: int) -> int:
    return math.ceil(total / page_size) if total else 0
