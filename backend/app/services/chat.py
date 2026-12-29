"""Conversaciones por publicación y mensajes (ESPECIFICACION.md §5.6)."""

import math

from sqlalchemy import ColumnElement, and_, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import Conflict, NotFound
from app.models.chat import Conversation, Message, MessageKind, Offer, OfferStatus
from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from app.schemas.chat import (
    ConversationDetail,
    ConversationListing,
    ConversationPage,
    ConversationPermissions,
    ConversationSummary,
    InterestedBuyer,
    MessageOut,
    OfferOut,
    PartyOut,
)
from app.services import notifications
from app.services.listings import cover_out, get_owned_listing
from app.services.pagination import clamp_page

S = ListingStatus
CONTACTABLE = {S.active, S.reserved}
NO_MESSAGES = {S.deleted, S.hidden}


def _preview(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= 120 else text[:117] + "…"


def conversation_link(conversation_id: int) -> str:
    return f"/mensajes/{conversation_id}"


# --- Acceso ---------------------------------------------------------------------------------


def get_conversation_for(db: Session, user: User, conversation_id: int) -> Conversation:
    conv = db.get(Conversation, conversation_id)
    if conv is None or conv.role_of(user.id) is None:
        raise NotFound("No encontramos esa conversación.")
    return conv


def can_send(conv: Conversation) -> bool:
    return (
        conv.listing.status not in NO_MESSAGES
        and conv.buyer.status == UserStatus.active
        and conv.seller.status == UserStatus.active
    )


def _ensure_can_send(conv: Conversation) -> None:
    if conv.listing.status in NO_MESSAGES:
        raise Conflict("Esta publicación ya no está disponible; no se pueden enviar mensajes.")
    if conv.buyer.status != UserStatus.active or conv.seller.status != UserStatus.active:
        raise Conflict("No se pueden enviar mensajes en esta conversación.")


# --- Mensajes -------------------------------------------------------------------------------


def add_message(
    db: Session,
    conv: Conversation,
    sender: User | None,
    body: str,
    *,
    kind: MessageKind = MessageKind.text,
    offer: Offer | None = None,
    notify_other: bool = True,
) -> Message:
    """Agrega un mensaje (sin commit) y actualiza la conversación y las notificaciones."""
    now = utcnow()
    message = Message(
        conversation_id=conv.id,
        sender_id=sender.id if sender else None,
        kind=kind,
        body=body,
        offer_id=offer.id if offer else None,
        created_at=now,
    )
    db.add(message)
    conv.last_message_at = now
    conv.last_message_preview = _preview(body)
    if sender is not None:
        # Quien escribe ya leyó todo lo anterior.
        if sender.id == conv.buyer_id:
            conv.buyer_last_read_at = now
        else:
            conv.seller_last_read_at = now
        if notify_other and kind == MessageKind.text:
            recipient = conv.other_party(sender.id)
            notifications.notify(
                db,
                recipient.id,
                "message_received",
                f"Mensaje de {sender.display_name}",
                _preview(body),
                conversation_link(conv.id),
                group_key="conversation_id",
                group_value=conv.id,
            )
    db.flush()
    return message


def system_message(db: Session, conv: Conversation, body: str, actor: User | None = None) -> None:
    add_message(db, conv, None, body, kind=MessageKind.system)
    # Un mensaje del sistema causado por mí no debe aparecer como no leído para mí.
    if actor is not None:
        mark_read_flag(conv, actor.id)


def mark_read_flag(conv: Conversation, user_id: int) -> None:
    now = utcnow()
    if user_id == conv.buyer_id:
        conv.buyer_last_read_at = now
    elif user_id == conv.seller_id:
        conv.seller_last_read_at = now


def start_conversation(db: Session, buyer: User, listing_id: int, body: str) -> Conversation:
    listing = db.get(Listing, listing_id)
    if (
        listing is None
        or listing.status not in CONTACTABLE
        or listing.seller.status != UserStatus.active
    ):
        raise NotFound("Esta publicación ya no está disponible.")
    if listing.seller_id == buyer.id:
        raise Conflict("No puedes escribirte en tu propia publicación.")
    conv = get_or_create_conversation(db, buyer, listing)
    _ensure_can_send(conv)
    add_message(db, conv, buyer, body)
    db.commit()
    return conv


def get_or_create_conversation(db: Session, buyer: User, listing: Listing) -> Conversation:
    conv = db.scalar(
        select(Conversation).where(
            Conversation.listing_id == listing.id, Conversation.buyer_id == buyer.id
        )
    )
    if conv is None:
        conv = Conversation(listing_id=listing.id, buyer_id=buyer.id, seller_id=listing.seller_id)
        db.add(conv)
        db.flush()
        db.refresh(conv)
    return conv


def send_message(db: Session, user: User, conversation_id: int, body: str) -> Message:
    conv = get_conversation_for(db, user, conversation_id)
    _ensure_can_send(conv)
    message = add_message(db, conv, user, body)
    db.commit()
    db.refresh(message)
    return message


def list_messages(
    db: Session,
    user: User,
    conversation_id: int,
    before_id: int | None,
    after_id: int | None,
    limit: int,
) -> list[Message]:
    conv = get_conversation_for(db, user, conversation_id)
    stmt = select(Message).where(Message.conversation_id == conv.id)
    if after_id is not None:
        return list(db.scalars(stmt.where(Message.id > after_id).order_by(Message.id).limit(100)))
    if before_id is not None:
        stmt = stmt.where(Message.id < before_id)
    latest = list(db.scalars(stmt.order_by(Message.id.desc()).limit(limit)))
    latest.reverse()
    return latest


def mark_read(db: Session, user: User, conversation_id: int) -> None:
    conv = get_conversation_for(db, user, conversation_id)
    mark_read_flag(conv, user.id)
    notifications.mark_group_read(db, user.id, "message_received", "conversation_id", conv.id)
    db.commit()


# --- Lecturas -------------------------------------------------------------------------------


def _unread_condition(user_id: int) -> ColumnElement[bool]:
    """Mensajes que no escribí yo, posteriores a mi última lectura."""
    my_last_read = func.coalesce(
        func.iif(
            Conversation.buyer_id == user_id,
            Conversation.buyer_last_read_at,
            Conversation.seller_last_read_at,
        ),
        "1970-01-01",
    )
    return and_(
        Message.conversation_id == Conversation.id,
        or_(Message.sender_id.is_(None), Message.sender_id != user_id),
        Message.created_at > my_last_read,
    )


def unread_counts(db: Session, user: User, conversation_ids: list[int]) -> dict[int, int]:
    if not conversation_ids:
        return {}
    rows = db.execute(
        select(Conversation.id, func.count(Message.id))
        .join(Message, _unread_condition(user.id))
        .where(Conversation.id.in_(conversation_ids))
        .group_by(Conversation.id)
    )
    return {key: count for key, count in rows}  # noqa: C416 (Result no admite dict())


def unread_conversations(db: Session, user: User) -> int:
    """Cuántas conversaciones tienen mensajes sin leer (para el badge)."""
    return (
        db.scalar(
            select(func.count(func.distinct(Conversation.id)))
            .join(Message, _unread_condition(user.id))
            .where(or_(Conversation.buyer_id == user.id, Conversation.seller_id == user.id))
        )
        or 0
    )


def pending_offer_for(db: Session, conv: Conversation) -> Offer | None:
    return db.scalar(
        select(Offer).where(Offer.conversation_id == conv.id, Offer.status == OfferStatus.pending)
    )


def offer_out(offer: Offer) -> OfferOut:
    return OfferOut.model_validate(offer, from_attributes=True)


def summary(conv: Conversation, user: User, unread: int) -> ConversationSummary:
    other = conv.other_party(user.id)
    listing = conv.listing
    return ConversationSummary(
        id=conv.id,
        role="buyer" if user.id == conv.buyer_id else "seller",
        listing=ConversationListing(
            id=listing.id,
            slug=listing.slug,
            title=listing.title,
            price=listing.price,
            status=listing.status,
            is_negotiable=listing.is_negotiable,
            cover=cover_out(listing),
        ),
        other_party=PartyOut(
            id=other.id, display_name=other.display_name, avatar_url=other.avatar_sm_url
        ),
        last_message_preview=conv.last_message_preview,
        last_message_at=conv.last_message_at,
        unread_count=unread,
    )


def detail(db: Session, conv: Conversation, user: User) -> ConversationDetail:
    base = summary(conv, user, unread_counts(db, user, [conv.id]).get(conv.id, 0))
    listing = conv.listing
    is_seller = conv.role_of(user.id) == "seller"
    pending = pending_offer_for(db, conv)
    sendable = can_send(conv)
    min_offer = (
        math.ceil(listing.price * settings.offer_min_ratio / 1000) * 1000 if listing.price else None
    )
    return ConversationDetail(
        **base.model_dump(),
        permissions=ConversationPermissions(
            can_send=sendable,
            can_offer=sendable and not is_seller and listing.status == S.active and pending is None,
            can_reserve=sendable and is_seller and listing.status == S.active,
            can_unreserve=is_seller and listing.status == S.reserved,
            can_mark_sold=is_seller and listing.status in {S.active, S.reserved, S.paused},
        ),
        pending_offer=offer_out(pending) if pending else None,
        reserved_for_other_party=listing.status == S.reserved
        and listing.reserved_for_id == conv.buyer_id,
        min_offer=min_offer,
    )


def list_conversations(db: Session, user: User, page: int, page_size: int) -> ConversationPage:
    page, page_size = clamp_page(page, page_size)
    base = select(Conversation).where(
        or_(Conversation.buyer_id == user.id, Conversation.seller_id == user.id)
    )
    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    convs = list(
        db.scalars(
            base.order_by(Conversation.last_message_at.desc(), Conversation.id.desc())
            # La portada de cada publicación en una sola consulta (evita N+1).
            .options(selectinload(Conversation.listing).selectinload(Listing.images))
            .limit(page_size)
            .offset((page - 1) * page_size)
        ).unique()
    )
    unread = unread_counts(db, user, [c.id for c in convs])
    return ConversationPage(
        items=[summary(c, user, unread.get(c.id, 0)) for c in convs],
        total=total,
        page=page,
        page_size=page_size,
        pages=math.ceil(total / page_size) if total else 0,
    )


def message_out(message: Message, user: User) -> MessageOut:
    return MessageOut(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        kind=message.kind,
        body=message.body,
        offer=offer_out(message.offer) if message.offer else None,
        created_at=message.created_at,
        is_mine=message.sender_id == user.id,
    )


def interested_buyers(db: Session, seller: User, listing_id: int) -> list[InterestedBuyer]:
    listing = get_owned_listing(db, seller, listing_id)
    convs = db.scalars(
        select(Conversation)
        .where(Conversation.listing_id == listing.id)
        .order_by(Conversation.last_message_at.desc())
    ).unique()
    return [
        InterestedBuyer(
            user_id=c.buyer.id,
            display_name=c.buyer.display_name,
            avatar_url=c.buyer.avatar_sm_url,
            conversation_id=c.id,
            last_message_at=c.last_message_at,
        )
        for c in convs
        if c.buyer.status == UserStatus.active
    ]


def conversation_counts(db: Session, listing_ids: list[int]) -> dict[int, int]:
    if not listing_ids:
        return {}
    rows = db.execute(
        select(Conversation.listing_id, func.count())
        .where(Conversation.listing_id.in_(listing_ids))
        .group_by(Conversation.listing_id)
    )
    return {key: count for key, count in rows}  # noqa: C416 (Result no admite dict())


def conversation_between(db: Session, listing_id: int, buyer_id: int) -> Conversation | None:
    return db.scalar(
        select(Conversation).where(
            Conversation.listing_id == listing_id, Conversation.buyer_id == buyer_id
        )
    )
