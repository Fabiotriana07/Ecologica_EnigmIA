"""Chat entre clientes y el equipo de la tienda (ESPECIFICACION.md V2.4)."""

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.errors import NotFound
from app.models.chat import Conversation, ConversationStatus, Message
from app.models.product import Product, ProductStatus
from app.models.user import User
from app.schemas.chat import (
    ConversationCustomer,
    ConversationPage,
    ConversationProduct,
    ConversationStart,
    ConversationSummary,
    MessageOut,
)
from app.services import audit, notifications
from app.services.orders import get_customer_order, notify_staff
from app.services.pagination import paginate
from app.services.products import cover_out

EPOCH = "1970-01-01"


def _preview(body: str) -> str:
    text = " ".join(body.split())
    return text if len(text) <= 110 else text[:109] + "…"


def _customer_unread() -> ColumnElement[bool]:
    return and_(
        Conversation.last_message_from_staff.is_(True),
        Conversation.last_message_at > func.coalesce(Conversation.customer_last_read_at, EPOCH),
    )


def _staff_unread() -> ColumnElement[bool]:
    return and_(
        Conversation.last_message_from_staff.is_(False),
        Conversation.last_message_at > func.coalesce(Conversation.staff_last_read_at, EPOCH),
    )


def _is_unread(conv: Conversation, staff: bool) -> bool:
    if staff:
        read = conv.staff_last_read_at
        return not conv.last_message_from_staff and (read is None or conv.last_message_at > read)
    read = conv.customer_last_read_at
    return conv.last_message_from_staff and (read is None or conv.last_message_at > read)


def summary(conv: Conversation, *, staff: bool) -> ConversationSummary:
    product = conv.product
    return ConversationSummary(
        id=conv.id,
        subject=conv.subject,
        status=conv.status,
        product=ConversationProduct(
            id=product.id,
            slug=product.slug,
            title=product.title,
            price=product.price,
            cover=cover_out(product),
        )
        if product
        else None,
        order_code=conv.order.code if conv.order else None,
        last_message_preview=conv.last_message_preview,
        last_message_at=conv.last_message_at,
        last_message_from_staff=conv.last_message_from_staff,
        unread=_is_unread(conv, staff),
        customer=ConversationCustomer(
            id=conv.customer.id, display_name=conv.customer.display_name, email=conv.customer.email
        )
        if staff
        else None,
    )


def message_out(message: Message, viewer: User) -> MessageOut:
    if message.from_staff:
        author = "Equipo de la tienda"
    else:
        author = message.sender.display_name if message.sender else "Cliente"
    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        body=message.body,
        from_staff=message.from_staff,
        author_name=author,
        created_at=message.created_at,
        is_mine=message.sender_id == viewer.id,
    )


def _add_message(db: Session, conv: Conversation, sender: User, body: str, staff: bool) -> Message:
    now = utcnow()
    message = Message(
        conversation_id=conv.id, sender_id=sender.id, from_staff=staff, body=body, created_at=now
    )
    db.add(message)
    conv.last_message_at = now
    conv.last_message_preview = _preview(body)
    conv.last_message_from_staff = staff
    if staff:
        conv.staff_last_read_at = now
        notifications.notify(
            db,
            conv.customer_id,
            "store_reply",
            "La tienda te respondió",
            _preview(body),
            f"/mensajes/{conv.id}",
            group_key="conversation_id",
            group_value=conv.id,
        )
    else:
        conv.customer_last_read_at = now
        if conv.status == ConversationStatus.closed:
            conv.status = ConversationStatus.open
        notify_staff(
            db,
            "customer_message",
            f"Mensaje de {sender.display_name}",
            _preview(body),
            f"/admin/mensajes/{conv.id}",
        )
    db.flush()
    return message


# --- Cliente ----------------------------------------------------------------------------------


def start_conversation(db: Session, user: User, data: ConversationStart) -> Conversation:
    product: Product | None = None
    order_id: int | None = None
    if data.product_id is not None:
        product = db.get(Product, data.product_id)
        if product is None or product.status == ProductStatus.draft:
            raise NotFound("No encontramos ese producto.")
    if data.order_code:
        order_id = get_customer_order(db, user, data.order_code).id
    if data.subject:
        subject = data.subject
    elif data.order_code:
        subject = f"Pedido {data.order_code.strip().upper()}"
    elif product is not None:
        subject = product.title or "Pregunta sobre un producto"
    else:
        subject = "Consulta general"

    conv = Conversation(
        customer_id=user.id,
        product_id=product.id if product else None,
        order_id=order_id,
        subject=subject[:120],
    )
    db.add(conv)
    db.flush()
    _add_message(db, conv, user, data.message, staff=False)
    db.commit()
    db.refresh(conv)
    return conv


def get_customer_conversation(db: Session, user: User, conversation_id: int) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if conv is None or conv.customer_id != user.id:
        raise NotFound("No encontramos esa conversación.")
    return conv


def customer_send(db: Session, user: User, conversation_id: int, body: str) -> Message:
    conv = get_customer_conversation(db, user, conversation_id)
    message = _add_message(db, conv, user, body, staff=False)
    db.commit()
    db.refresh(message)
    return message


def list_messages(
    db: Session, conv: Conversation, before_id: int | None, after_id: int | None, limit: int
) -> list[Message]:
    stmt = select(Message).where(Message.conversation_id == conv.id)
    if after_id is not None:
        return list(db.scalars(stmt.where(Message.id > after_id).order_by(Message.id).limit(100)))
    if before_id is not None:
        stmt = stmt.where(Message.id < before_id)
    latest = list(db.scalars(stmt.order_by(Message.id.desc()).limit(limit)))
    latest.reverse()
    return latest


def customer_conversations(db: Session, user: User, page: int, page_size: int) -> ConversationPage:
    stmt = (
        select(Conversation)
        .where(Conversation.customer_id == user.id)
        .order_by(Conversation.last_message_at.desc(), Conversation.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return ConversationPage(
        items=[summary(c, staff=False) for c in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def mark_read_customer(db: Session, user: User, conversation_id: int) -> None:
    conv = get_customer_conversation(db, user, conversation_id)
    conv.customer_last_read_at = utcnow()
    notifications.mark_group_read(db, user.id, "store_reply", "conversation_id", conv.id)
    db.commit()


def unread_for_customer(db: Session, user: User) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Conversation)
            .where(Conversation.customer_id == user.id, _customer_unread())
        )
        or 0
    )


# --- Equipo -----------------------------------------------------------------------------------


def get_conversation(db: Session, conversation_id: int) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise NotFound("No encontramos esa conversación.")
    return conv


def staff_inbox(
    db: Session,
    *,
    status: ConversationStatus | None,
    unread_only: bool,
    q: str | None,
    page: int,
    page_size: int,
) -> ConversationPage:
    stmt = select(Conversation).join(User, User.id == Conversation.customer_id)
    if status is not None:
        stmt = stmt.where(Conversation.status == status)
    if unread_only:
        stmt = stmt.where(_staff_unread())
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(User.display_name).like(like),
                func.lower(User.email).like(like),
                func.lower(Conversation.subject).like(like),
            )
        )
    stmt = stmt.order_by(Conversation.last_message_at.desc(), Conversation.id.desc())
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return ConversationPage(
        items=[summary(c, staff=True) for c in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def staff_reply(db: Session, admin: User, conversation_id: int, body: str) -> Message:
    conv = get_conversation(db, conversation_id)
    if conv.status == ConversationStatus.closed:
        conv.status = ConversationStatus.open
    message = _add_message(db, conv, admin, body, staff=True)
    db.commit()
    db.refresh(message)
    return message


def mark_read_staff(db: Session, conversation_id: int) -> None:
    conv = get_conversation(db, conversation_id)
    conv.staff_last_read_at = utcnow()
    db.commit()


def set_status(
    db: Session, admin: User, conversation_id: int, status: ConversationStatus, ip: str | None
) -> Conversation:
    conv = get_conversation(db, conversation_id)
    conv.status = status
    audit.record(db, admin, f"conversation.{status.value}", "conversation", conv.id, ip)
    db.commit()
    db.refresh(conv)
    return conv


def unread_for_staff(db: Session) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(Conversation)
            .where(Conversation.status == ConversationStatus.open, _staff_unread())
        )
        or 0
    )
