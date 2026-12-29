"""Actividad demo: conversaciones, ofertas, ventas con reseñas y reportes.

Usa los servicios reales para que los mensajes del sistema, las notificaciones y la reputación
queden coherentes, y después corre las fechas hacia atrás para que la demo no parezca recién
creada. Idempotente: si ya hay conversaciones, no hace nada.
"""

import random
from collections.abc import Iterable
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.chat import Conversation, Message, Offer
from app.models.listing import Listing, ListingStatus
from app.models.moderation import Report, ReportReason, ReportTarget
from app.models.notification import Notification
from app.models.sale import Review, Sale
from app.models.user import User
from app.schemas.admin import ReportIn
from app.services import chat, offers, reports, sales

Rating = tuple[int, str] | None

# (comprador relativo al vendedor, días atrás, % del precio, reseña del comprador, del vendedor)
SALES: list[tuple[int, int, float, Rating, Rating]] = [
    (
        1,
        18,
        1.0,
        (5, "Todo tal cual la publicación. Muy puntual en la entrega."),
        (5, "Excelente comprador, pagó al recibir y sin vueltas."),
    ),
    (
        2,
        12,
        0.9,
        (5, "Me lo mostró funcionando y hasta me ayudó a subirlo al carro."),
        (4, "Todo bien, solo llegó un poco tarde."),
    ),
    (
        3,
        9,
        1.0,
        (4, "Funciona bien. Tenía un rayón que no se veía en las fotos, pero el precio era justo."),
        None,
    ),
    (
        4,
        6,
        0.95,
        (5, "Súper recomendado. Respondió rápido y fue muy honesto con la falla."),
        (5, "Muy amable, cero problemas."),
    ),
    (
        5,
        4,
        1.0,
        (3, "El aparato funciona, pero tocó esperar dos días para la entrega."),
        (4, "Buen comprador, se comunicó todo el tiempo."),
    ),
    (1, 2, 0.85, (5, "Perfecto estado. Gracias por la paciencia con mis preguntas."), None),
]

SALE_CHAT = [
    ("buyer", "Hola, ¿sigue disponible?"),
    ("seller", "¡Hola! Sí, sigue disponible. ¿Quieres venir a verlo funcionando?"),
    ("buyer", "Listo. ¿Te queda bien mañana en la tarde?"),
    ("seller", "Sí, te espero. Te mando la ubicación por aquí."),
]


def _price_at(listing: Listing, pct: float) -> int:
    """Un porcentaje del precio, redondeado a miles."""
    return max(1000, round((listing.price or 0) * pct / 1000) * 1000)


def _pick(
    listings: list[Listing],
    used: set[int],
    *,
    seller_id: int | None = None,
    not_seller_id: int | None = None,
    negotiable: bool = False,
) -> Listing | None:
    for listing in listings:
        if listing.id in used or listing.price is None:
            continue
        if seller_id is not None and listing.seller_id != seller_id:
            continue
        if not_seller_id is not None and listing.seller_id == not_seller_id:
            continue
        if negotiable and not listing.is_negotiable:
            continue
        used.add(listing.id)
        return listing
    return None


def _max_notification_id(db: Session) -> int:
    return db.scalar(select(func.max(Notification.id))) or 0


def _backdate(
    db: Session,
    conv: Conversation,
    start: datetime,
    notifications_after: int,
    rng: random.Random,
    *,
    read: bool,
    sale: Sale | None = None,
) -> None:
    """Reparte los mensajes del escenario desde `start` y ajusta todo lo que cuelga de ellos."""
    when = start
    messages: Iterable[Message] = db.scalars(
        select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)
    )
    shifted: dict[int, datetime] = {}
    last_sent: dict[int, datetime] = {}
    for message in messages:
        message.created_at = when
        shifted[message.id] = when
        if message.sender_id is not None:
            last_sent[message.sender_id] = when
        if message.offer_id is not None:
            offer = db.get(Offer, message.offer_id)
            if offer is not None:
                lifetime = offer.expires_at - offer.created_at
                offer.created_at = when
                offer.expires_at = when + lifetime
        when += timedelta(minutes=rng.randint(4, 55))
    last = max(shifted.values()) if shifted else start
    conv.created_at = start
    conv.last_message_at = last
    for offer in db.scalars(select(Offer).where(Offer.conversation_id == conv.id)):
        if offer.responded_at is not None:
            offer.responded_at = min(last, offer.created_at + timedelta(hours=2))
    if sale is not None:
        sale.created_at = last
        sale.listing.sold_at = last
        for i, review in enumerate(db.scalars(select(Review).where(Review.sale_id == sale.id))):
            review.created_at = last + timedelta(hours=6 + 14 * i)
    for i, note in enumerate(
        db.scalars(select(Notification).where(Notification.id > notifications_after))
    ):
        note.created_at = min(utcnow(), start + timedelta(minutes=10 * (i + 1)))
        if read:
            note.read_at = note.created_at + timedelta(hours=1)
    if read:
        conv.buyer_last_read_at = last + timedelta(minutes=1)
        conv.seller_last_read_at = last + timedelta(minutes=1)
    else:
        # Cada parte leyó hasta su último mensaje; lo posterior queda sin leer.
        conv.buyer_last_read_at = last_sent.get(conv.buyer_id)
        conv.seller_last_read_at = last_sent.get(conv.seller_id)
    db.commit()


def _seed_sales(
    db: Session, users: list[User], listings: list[Listing], used: set[int], rng: random.Random
) -> int:
    now = utcnow()
    created = 0
    # Una venta por persona demo, con sus publicaciones más antiguas: las destacadas siguen
    # activas en el inicio.
    oldest_first = list(reversed(listings))
    for seller_index, (rel, days, pct, buyer_review, seller_review) in enumerate(SALES):
        seller = users[seller_index % len(users)]
        listing = _pick(oldest_first, used, seller_id=seller.id)
        if listing is None:
            continue
        buyer = users[(seller_index + rel) % len(users)]
        before = _max_notification_id(db)
        conv = chat.start_conversation(db, buyer, listing.id, SALE_CHAT[0][1])
        for who, body in SALE_CHAT[1:]:
            chat.send_message(db, seller if who == "seller" else buyer, conv.id, body)
        sale = sales.mark_sold(db, seller, listing.id, buyer.id, _price_at(listing, pct))
        if buyer_review:
            sales.create_review(db, buyer, sale.id, *buyer_review)
        if seller_review:
            sales.create_review(db, seller, sale.id, *seller_review)
        _backdate(db, conv, now - timedelta(days=days), before, rng, read=True, sale=sale)
        created += 1
    return created


def _seed_conversations(
    db: Session, users: list[User], listings: list[Listing], used: set[int], rng: random.Random
) -> tuple[int, Message | None, Listing | None]:
    """Conversaciones en curso: ofertas pendientes, una rechazada y una sospechosa."""
    now = utcnow()
    ana, carlos, lucia, jorge, valentina, andres = users[:6]
    created = 0

    # 1) Carlos ofrece por algo de Ana (pendiente, sin leer para Ana).
    listing = _pick(listings, used, seller_id=ana.id, negotiable=True) or _pick(
        listings, used, not_seller_id=carlos.id, negotiable=True
    )
    if listing:
        before = _max_notification_id(db)
        conv = chat.start_conversation(
            db, carlos, listing.id, "Hola, ¿todavía lo tienes? ¿Lo puedo ver este fin de semana?"
        )
        chat.send_message(db, listing.seller, conv.id, "Hola, sí. El sábado en la mañana puedo.")
        offers.create_offer(
            db, carlos, listing.id, _price_at(listing, 0.85), "Te lo recojo yo mismo."
        )
        _backdate(db, conv, now - timedelta(hours=5), before, rng, read=False)
        created += 1

    # 2) Lucía ofrece por algo de Jorge (pendiente).
    listing = _pick(listings, used, seller_id=jorge.id, negotiable=True) or _pick(
        listings, used, not_seller_id=lucia.id, negotiable=True
    )
    if listing:
        before = _max_notification_id(db)
        conv = chat.start_conversation(db, lucia, listing.id, "Buenas, ¿tiene alguna falla?")
        chat.send_message(
            db, listing.seller, conv.id, "Ninguna, funciona perfecto. Te puedo mandar un video."
        )
        offers.create_offer(db, lucia, listing.id, _price_at(listing, 0.75), None)
        _backdate(db, conv, now - timedelta(hours=20), before, rng, read=False)
        created += 1

    # 3) Valentina ofrece por algo de Ana; Ana la rechaza.
    listing = _pick(listings, used, seller_id=ana.id, negotiable=True) or _pick(
        listings, used, not_seller_id=valentina.id, negotiable=True
    )
    if listing:
        before = _max_notification_id(db)
        conv = chat.start_conversation(
            db, valentina, listing.id, "Hola, ¿cuál es el último precio?"
        )
        offer = offers.create_offer(db, valentina, listing.id, _price_at(listing, 0.6), None)
        offers.reject_offer(db, listing.seller, offer.id)
        chat.send_message(db, listing.seller, conv.id, "Gracias, pero por ahora no lo bajo tanto.")
        _backdate(db, conv, now - timedelta(days=1, hours=3), before, rng, read=True)
        created += 1

    # 4) Lucía pregunta por algo de Andrés y él le pide pago por adelantado (se reporta).
    suspicious: Message | None = None
    listing = _pick(listings, used, seller_id=andres.id)
    if listing:
        before = _max_notification_id(db)
        conv = chat.start_conversation(db, lucia, listing.id, "Hola, ¿me lo puedes mostrar?")
        suspicious = chat.send_message(
            db,
            andres,
            conv.id,
            "Si me consignas hoy el 50 % por Nequi te lo separo y te lo envío. Sin anticipo no.",
        )
        _backdate(db, conv, now - timedelta(days=2), before, rng, read=False)
        created += 1

    # 5) Jorge pregunta algo simple a Carlos (respondido).
    listing = _pick(listings, used, seller_id=carlos.id)
    if listing:
        before = _max_notification_id(db)
        conv = chat.start_conversation(db, jorge, listing.id, "¿Hace envíos a otra ciudad?")
        chat.send_message(
            db, carlos, conv.id, "Sí, por transportadora. El envío lo paga quien compra."
        )
        _backdate(db, conv, now - timedelta(days=3), before, rng, read=True)
        created += 1

    other_listing = _pick(listings, used, seller_id=andres.id)
    return created, suspicious, other_listing


def _seed_reports(
    db: Session,
    users: list[User],
    suspicious: Message | None,
    reported_listing: Listing | None,
) -> int:
    _, _, lucia, jorge, valentina, andres = users[:6]
    data: list[tuple[User, ReportIn]] = []
    if suspicious is not None:
        data.append(
            (
                lucia,
                ReportIn(
                    target_type=ReportTarget.message,
                    target_id=suspicious.id,
                    reason=ReportReason.fraud,
                    details="Me pide consignar la mitad por adelantado antes de verlo.",
                ),
            )
        )
    if reported_listing is not None:
        data.append(
            (
                jorge,
                ReportIn(
                    target_type=ReportTarget.listing,
                    target_id=reported_listing.id,
                    reason=ReportReason.wrong_info,
                    details="La marca de la foto no coincide con la del título.",
                ),
            )
        )
    data.append(
        (
            valentina,
            ReportIn(
                target_type=ReportTarget.user,
                target_id=andres.id,
                reason=ReportReason.spam,
                details="Me escribió varias veces ofreciendo cosas por fuera de la app.",
            ),
        )
    )
    created = 0
    for i, (reporter, payload) in enumerate(data):
        report = reports.create_report(db, reporter, payload)
        report.created_at = utcnow() - timedelta(hours=30 - 9 * i)
        created += 1
    db.commit()
    return created


def _close_orphan_sales(db: Session) -> None:
    """Las publicaciones demo marcadas como vendidas sin venta registrada (vendidas por fuera)."""
    sold = db.scalars(
        select(Listing).where(
            Listing.status == ListingStatus.sold,
            ~select(Sale.id).where(Sale.listing_id == Listing.id).exists(),
        )
    )
    for listing in sold:
        db.add(
            Sale(
                listing_id=listing.id,
                seller_id=listing.seller_id,
                buyer_id=None,
                final_price=listing.price or 0,
                created_at=listing.sold_at or utcnow(),
            )
        )
        listing.seller.sales_count += 1
    db.commit()


def seed_activity(db: Session) -> dict[str, int]:
    if db.scalar(select(func.count()).select_from(Conversation)):
        return {"conversaciones creadas": 0}
    users = list(
        db.scalars(select(User).where(User.email.like("%@demo.example.com")).order_by(User.id))
    )
    if len(users) < 6:
        return {"conversaciones creadas": 0}
    listings = list(
        db.scalars(
            select(Listing)
            .where(
                Listing.status == ListingStatus.active, Listing.seller_id.in_([u.id for u in users])
            )
            .order_by(Listing.id)
        )
    )
    rng = random.Random(7)
    used: set[int] = set()
    _close_orphan_sales(db)
    sold = _seed_sales(db, users, listings, used, rng)
    talks, suspicious, reported_listing = _seed_conversations(db, users, listings, used, rng)
    opened = _seed_reports(db, users, suspicious, reported_listing)
    return {
        "ventas con reseñas": sold,
        "conversaciones creadas": sold + talks,
        "reportes abiertos": opened,
        "reportes totales": db.scalar(select(func.count()).select_from(Report)) or 0,
    }
