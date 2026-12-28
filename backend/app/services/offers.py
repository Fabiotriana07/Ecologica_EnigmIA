"""Ofertas de precio y reservas (ESPECIFICACION.md §5.7 y §5.3)."""

import math
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.models.chat import Conversation, MessageKind, Offer, OfferStatus
from app.models.listing import Listing, ListingStatus
from app.models.user import User, UserStatus
from app.services import chat, notifications
from app.services.listings import check_transition, get_owned_listing
from app.utils.money import format_cop

S = ListingStatus
REMINDER = (
    "Recuerden: revisen el aparato funcionando y paguen al recibirlo. "
    "Nunca hagan pagos por adelantado."
)


def _min_offer(price: int) -> int:
    return math.ceil(price * settings.offer_min_ratio / 1000) * 1000


def create_offer(db: Session, buyer: User, listing_id: int, amount: int, note: str | None) -> Offer:
    listing = db.get(Listing, listing_id)
    if listing is None or listing.seller.status != UserStatus.active:
        raise NotFound("Esta publicación ya no está disponible.")
    if listing.seller_id == buyer.id:
        raise Conflict("No puedes ofertar por tu propia publicación.")
    if listing.status != S.active or listing.price is None:
        raise Conflict("Esta publicación no está recibiendo ofertas en este momento.")
    minimum = _min_offer(listing.price)
    if amount < minimum:
        raise ValidationFailed(fields={"amount": f"La oferta mínima es {format_cop(minimum)}."})
    if amount >= listing.price:
        raise ValidationFailed(fields={"amount": "La oferta debe ser menor al precio publicado."})
    conv = chat.get_or_create_conversation(db, buyer, listing)
    if chat.pending_offer_for(db, conv) is not None:
        raise Conflict("Ya tienes una oferta pendiente en esta publicación.")

    now = utcnow()
    offer = Offer(
        listing_id=listing.id,
        conversation_id=conv.id,
        buyer_id=buyer.id,
        amount=amount,
        status=OfferStatus.pending,
        expires_at=now + timedelta(hours=settings.offer_expiration_hours),
    )
    db.add(offer)
    db.flush()
    body = f"Ofreció {format_cop(amount)}"
    if note:
        body += f": {note}"
    chat.add_message(db, conv, buyer, body, kind=MessageKind.offer, offer=offer, notify_other=False)
    notifications.notify(
        db,
        listing.seller_id,
        "offer_received",
        f"Nueva oferta de {format_cop(amount)}",
        f"{buyer.display_name} ofertó por «{listing.title}».",
        chat.conversation_link(conv.id),
        conversation_id=conv.id,
        offer_id=offer.id,
    )
    db.commit()
    db.refresh(offer)
    return offer


def _get_offer(db: Session, offer_id: int) -> Offer:
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise NotFound("No encontramos esa oferta.")
    return offer


def _ensure_pending(offer: Offer) -> None:
    if offer.status != OfferStatus.pending:
        raise Conflict("Esta oferta ya no está pendiente.")
    if offer.expires_at <= utcnow():
        raise Conflict("Esta oferta ya venció.")


def reject_other_offers(
    db: Session, listing: Listing, keep_offer_id: int | None, reason: str
) -> None:
    others = db.scalars(
        select(Offer).where(
            Offer.listing_id == listing.id,
            Offer.status == OfferStatus.pending,
            Offer.id != (keep_offer_id or 0),
        )
    )
    now = utcnow()
    for other in others:
        other.status = OfferStatus.rejected
        other.responded_at = now
        chat.system_message(
            db, other.conversation, f"La oferta de {format_cop(other.amount)} se cerró: {reason}"
        )
        notifications.notify(
            db,
            other.buyer_id,
            "offer_rejected",
            "Tu oferta se cerró",
            f"«{listing.title}»: {reason}",
            chat.conversation_link(other.conversation_id),
            offer_id=other.id,
        )


def accept_offer(db: Session, seller: User, offer_id: int) -> Offer:
    offer = _get_offer(db, offer_id)
    conv = offer.conversation
    if conv.seller_id != seller.id:
        raise NotFound("No encontramos esa oferta.")
    _ensure_pending(offer)
    listing = conv.listing
    check_transition(listing, "reserve")
    now = utcnow()
    offer.status = OfferStatus.accepted
    offer.responded_at = now
    listing.status = S.reserved
    listing.reserved_for_id = offer.buyer_id
    chat.system_message(
        db,
        conv,
        f"Oferta de {format_cop(offer.amount)} aceptada. "
        f"La publicación quedó reservada. {REMINDER}",
        actor=seller,
    )
    notifications.notify(
        db,
        offer.buyer_id,
        "offer_accepted",
        "¡Aceptaron tu oferta!",
        f"{seller.display_name} aceptó {format_cop(offer.amount)} por «{listing.title}». "
        "Coordinen la entrega.",
        chat.conversation_link(conv.id),
        offer_id=offer.id,
    )
    reject_other_offers(db, listing, offer.id, "el vendedor aceptó otra oferta.")
    db.commit()
    db.refresh(offer)
    return offer


def reject_offer(db: Session, seller: User, offer_id: int) -> Offer:
    offer = _get_offer(db, offer_id)
    conv = offer.conversation
    if conv.seller_id != seller.id:
        raise NotFound("No encontramos esa oferta.")
    _ensure_pending(offer)
    offer.status = OfferStatus.rejected
    offer.responded_at = utcnow()
    chat.system_message(
        db, conv, f"La oferta de {format_cop(offer.amount)} fue rechazada.", actor=seller
    )
    notifications.notify(
        db,
        offer.buyer_id,
        "offer_rejected",
        "Rechazaron tu oferta",
        f"Tu oferta de {format_cop(offer.amount)} por «{conv.listing.title}» no fue aceptada. "
        "Puedes conversar o hacer otra.",
        chat.conversation_link(conv.id),
        offer_id=offer.id,
    )
    db.commit()
    db.refresh(offer)
    return offer


def withdraw_offer(db: Session, buyer: User, offer_id: int) -> Offer:
    offer = _get_offer(db, offer_id)
    if offer.buyer_id != buyer.id:
        raise NotFound("No encontramos esa oferta.")
    if offer.status != OfferStatus.pending:
        raise Conflict("Esta oferta ya no está pendiente.")
    offer.status = OfferStatus.withdrawn
    offer.responded_at = utcnow()
    chat.system_message(
        db, offer.conversation, f"Se retiró la oferta de {format_cop(offer.amount)}.", actor=buyer
    )
    db.commit()
    db.refresh(offer)
    return offer


def expire_offers(db: Session) -> int:
    now = utcnow()
    offers = list(
        db.scalars(
            select(Offer).where(Offer.status == OfferStatus.pending, Offer.expires_at <= now)
        )
    )
    for offer in offers:
        offer.status = OfferStatus.expired
        offer.responded_at = now
        chat.system_message(
            db, offer.conversation, f"La oferta de {format_cop(offer.amount)} venció sin respuesta."
        )
        notifications.notify(
            db,
            offer.buyer_id,
            "offer_expired",
            "Tu oferta venció",
            f"Tu oferta por «{offer.conversation.listing.title}» venció sin respuesta.",
            chat.conversation_link(offer.conversation_id),
            offer_id=offer.id,
        )
    db.commit()
    return len(offers)


# --- Reservas -------------------------------------------------------------------------------


def reserve(db: Session, seller: User, listing_id: int, buyer_id: int | None) -> Listing:
    listing = get_owned_listing(db, seller, listing_id)
    check_transition(listing, "reserve")
    conv: Conversation | None = None
    if buyer_id is not None:
        conv = chat.conversation_between(db, listing.id, buyer_id)
        if conv is None:
            raise ValidationFailed(
                fields={"buyer_id": "Solo puedes reservar para alguien que te haya escrito."}
            )
    listing.status = S.reserved
    listing.reserved_for_id = buyer_id
    if conv is not None:
        chat.system_message(
            db, conv, f"La publicación quedó reservada para ti. {REMINDER}", actor=seller
        )
        notifications.notify(
            db,
            conv.buyer_id,
            "listing_reserved",
            "Te reservaron un aparato",
            f"{seller.display_name} reservó «{listing.title}» para ti.",
            chat.conversation_link(conv.id),
            listing_id=listing.id,
        )
    db.commit()
    db.refresh(listing)
    return listing


def unreserve(db: Session, seller: User, listing_id: int) -> Listing:
    listing = get_owned_listing(db, seller, listing_id)
    check_transition(listing, "unreserve")
    if listing.reserved_for_id is not None:
        conv = chat.conversation_between(db, listing.id, listing.reserved_for_id)
        if conv is not None:
            chat.system_message(
                db,
                conv,
                "Se canceló la reserva; la publicación está disponible de nuevo.",
                actor=seller,
            )
    listing.status = S.active
    listing.reserved_for_id = None
    db.commit()
    db.refresh(listing)
    return listing


# --- Avisos ligados a publicaciones ---------------------------------------------------------


def notify_price_drop(db: Session, listing: Listing, old_price: int) -> None:
    from app.services.favorites import favoriter_ids

    for user_id in favoriter_ids(db, listing.id):
        if notifications.recently_notified(
            db, user_id, "price_drop", "listing_id", listing.id, timedelta(hours=24)
        ):
            continue
        notifications.notify(
            db,
            user_id,
            "price_drop",
            "¡Bajó de precio!",
            f"«{listing.title}» pasó de {format_cop(old_price)} "
            f"a {format_cop(listing.price or 0)}.",
            f"/p/{listing.id}/{listing.slug}",
            listing_id=listing.id,
        )


def close_offers_for_unavailable(db: Session, listing: Listing) -> None:
    reject_other_offers(db, listing, None, "la publicación ya no está disponible.")
