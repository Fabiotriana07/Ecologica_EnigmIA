"""Actividad demo de la tienda: tarifas, direcciones, pedidos en todos los estados, reseñas y chat.

Usa los servicios reales (con los correos silenciados) para que todo quede coherente y luego
corre las fechas hacia atrás. Idempotente: si ya hay pedidos, no hace nada.
"""

import random
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.catalog import City
from app.models.chat import Conversation, ConversationStatus, Message
from app.models.notification import Notification
from app.models.product import Product, ProductStatus
from app.models.review import Review
from app.models.shop import Order, OrderStatus, PaymentStatus, ShippingRate
from app.models.user import User, UserRole
from app.schemas.chat import ConversationStart
from app.schemas.shop import AddressIn, CartLineIn, OrderCreate, ReviewIn
from app.services import chat, orders, payments, reviews, shipping

# (ciudad, precio, días mínimos, días máximos)
RATES = [
    ("Bogotá", 12000, 1, 2),
    ("Soacha", 15000, 1, 2),
    ("Medellín", 18000, 2, 3),
    ("Bello", 18000, 2, 3),
    ("Cali", 20000, 2, 4),
    ("Barranquilla", 25000, 3, 5),
    ("Cartagena", 25000, 3, 5),
    ("Bucaramanga", 20000, 2, 4),
    ("Pereira", 18000, 2, 3),
    ("Manizales", 18000, 2, 3),
    ("Ibagué", 18000, 2, 3),
    ("Villavicencio", 20000, 2, 3),
]

# correo → (ciudad, dirección, barrio)
ADDRESSES = {
    "ana@demo.example.com": ("Medellín", "Cra. 43A # 12-30, apto 502", "El Poblado"),
    "carlos@demo.example.com": ("Bogotá", "Cl. 85 # 15-20, torre 2 apto 301", "Chicó"),
    "lucia@demo.example.com": ("Cali", "Av. 6N # 23-45", "Granada"),
    "jorge@demo.example.com": ("Bucaramanga", "Cra. 27 # 36-10", "Cabecera"),
    "valentina@demo.example.com": ("Barranquilla", "Cl. 79 # 50-12", "El Prado"),
    "andres@demo.example.com": ("Pereira", "Av. Circunvalar # 8-40", "Pinares"),
}

REVIEW_TEXTS = {
    5: "Llegó perfecto y funcionando tal cual la descripción. Muy buen empaque.",
    4: "Muy bien, tenía un detalle estético mínimo que ya estaba en las fotos.",
    3: "Funciona, pero la entrega tardó un día más de lo esperado.",
}

# (cliente, cantidad de productos, días atrás, estado final, calificaciones)
ORDERS: list[tuple[str, int, int, str, list[int]]] = [
    ("carlos@demo.example.com", 2, 26, "delivered", [5, 4]),
    ("ana@demo.example.com", 1, 21, "delivered", [5]),
    ("lucia@demo.example.com", 1, 17, "delivered", [4]),
    ("jorge@demo.example.com", 2, 12, "delivered", [5, 3]),
    ("valentina@demo.example.com", 1, 9, "delivered", []),
    ("carlos@demo.example.com", 1, 5, "shipped", []),
    ("andres@demo.example.com", 1, 3, "shipped", []),
    ("ana@demo.example.com", 1, 2, "preparing", []),
    ("lucia@demo.example.com", 2, 1, "paid", []),
    ("jorge@demo.example.com", 1, 4, "cancelled", []),
    ("carlos@demo.example.com", 1, 0, "pending_payment", []),
]


@contextmanager
def _quiet_emails() -> Iterator[None]:
    original = orders.send_email
    orders.send_email = lambda email: None
    try:
        yield
    finally:
        orders.send_email = original


def _seed_rates(db: Session) -> int:
    created = 0
    for name, price, dmin, dmax in RATES:
        city = db.scalar(select(City).where(City.name == name))
        if city is None:
            continue
        if db.scalar(select(ShippingRate.id).where(ShippingRate.city_id == city.id)):
            continue
        db.add(ShippingRate(city_id=city.id, price=price, days_min=dmin, days_max=dmax))
        created += 1
    db.commit()
    return created


def _seed_addresses(db: Session, users: dict[str, User]) -> dict[str, int]:
    ids: dict[str, int] = {}
    for email, (city_name, line, hood) in ADDRESSES.items():
        user = users[email]
        city = db.scalar(select(City).where(City.name == city_name))
        if city is None:
            continue
        address = shipping.create_address(
            db,
            user,
            AddressIn(
                label="Casa",
                recipient_name=user.full_name,
                phone=f"300 555 {1000 + user.id}",
                city_id=city.id,
                address_line=line,
                neighborhood=hood,
                is_default=True,
            ),
        )
        ids[email] = address.id
    return ids


def _shift(db: Session, order: Order, base: datetime, new_since: int) -> None:
    """Reparte las fechas del pedido desde `base` siguiendo el orden de sus eventos."""
    now = utcnow()
    offsets = {
        "created": timedelta(0),
        "paid": timedelta(minutes=12),
        "preparing": timedelta(hours=20),
        "shipped": timedelta(days=1, hours=3),
        "delivered": timedelta(days=3, hours=5),
        "cancelled": timedelta(hours=1, minutes=5),
    }
    for event in order.events:
        event.created_at = min(now, base + offsets.get(event.type, timedelta(minutes=30)))
    order.created_at = base
    for payment in order.payments:
        payment.created_at = base + timedelta(minutes=2)
    if order.paid_at:
        order.paid_at = min(now, base + offsets["paid"])
    if order.shipped_at:
        order.shipped_at = min(now, base + offsets["shipped"])
    if order.delivered_at:
        order.delivered_at = min(now, base + offsets["delivered"])
    if order.cancelled_at:
        order.cancelled_at = min(now, base + offsets["cancelled"])
    item_ids = [i.id for i in order.items]
    for review in db.scalars(select(Review).where(Review.order_item_id.in_(item_ids))):
        review.created_at = min(now, base + timedelta(days=4, hours=2))
    old = base < now - timedelta(days=2)
    for note in db.scalars(select(Notification).where(Notification.id > new_since)):
        note.created_at = min(now, base + timedelta(hours=1))
        if old:
            note.read_at = note.created_at + timedelta(hours=2)


def _create_one(
    db: Session,
    user: User,
    address_id: int,
    picks: list[Product],
    final: str,
    ratings: list[int],
    admin: User,
    rng: random.Random,
) -> Order:
    order, payment = orders.create_order(
        db,
        user,
        OrderCreate(
            items=[CartLineIn(product_id=p.id, quantity=1) for p in picks],
            address_id=address_id,
            customer_note="Llamar antes de llegar, por favor." if len(picks) > 1 else None,
        ),
    )
    code = order.code
    if final == "cancelled":
        orders.cancel(db, order, "No recibimos el pago a tiempo.", actor=None)
        db.commit()
        return order
    if final == "pending_payment":
        order.payment_expires_at = utcnow() + timedelta(hours=23)
        db.commit()
        return order
    payments.apply_result(
        db,
        payment,
        status=PaymentStatus.approved,
        transaction_id=f"SEED-{rng.randint(100000, 999999)}",
        method=rng.choice(["CARD", "PSE", "NEQUI"]),
    )
    if final in {"preparing", "shipped", "delivered"}:
        orders.mark_preparing(db, admin, code, None)
    if final in {"shipped", "delivered"}:
        orders.mark_shipped(
            db,
            admin,
            code,
            carrier=rng.choice(["Servientrega", "Coordinadora", "Interrapidísimo"]),
            tracking_number=str(rng.randint(10**9, 10**10 - 1)),
            tracking_url=None,
            ip=None,
        )
    if final == "delivered":
        orders.mark_delivered(db, admin, code, None)
        for item, rating in zip(order.items, ratings, strict=False):
            review = ReviewIn(rating=rating, comment=REVIEW_TEXTS[rating])
            reviews.create_review(db, user, code, item.id, review)
    return order


def _seed_orders(
    db: Session, users: dict[str, User], addresses: dict[str, int], admin: User, rng: random.Random
) -> int:
    candidates = list(
        db.scalars(
            select(Product)
            .where(
                Product.status == ProductStatus.active,
                Product.stock > 0,
                Product.is_featured.is_(False),
            )
            .order_by(Product.id.desc())
        )
    )
    used: set[int] = set()
    now = utcnow()
    created = 0
    with _quiet_emails():
        for email, count, days, final, ratings in ORDERS:
            picks = [p for p in candidates if p.id not in used][:count]
            if len(picks) < count or email not in addresses:
                continue
            used.update(p.id for p in picks)
            before = db.scalar(select(func.max(Notification.id))) or 0
            order = _create_one(
                db, users[email], addresses[email], picks, final, ratings, admin, rng
            )
            db.refresh(order)
            if days:
                _shift(db, order, now - timedelta(days=days, hours=rng.randint(1, 6)), before)
            db.commit()
            created += 1
    return created


def _seed_conversations(db: Session, users: dict[str, User], admin: User) -> int:
    product = db.scalar(
        select(Product).where(Product.status == ProductStatus.active, Product.is_featured)
    )
    created = 0
    # 1) Pregunta sobre un producto, ya respondida.
    if product is not None:
        conv = chat.start_conversation(
            db,
            users["valentina@demo.example.com"],
            ConversationStart(
                product_id=product.id, message="Hola, ¿este producto trae garantía y factura?"
            ),
        )
        chat.staff_reply(
            db,
            admin,
            conv.id,
            "¡Hola, Valentina! Sí: tiene la garantía que aparece en la ficha y te enviamos factura "
            "electrónica con el pedido.",
        )
        created += 1
    # 2) Pregunta sobre un pedido enviado, sin responder (aparece como no leída en el panel).
    shipped = db.scalar(select(Order).where(Order.status == OrderStatus.shipped).order_by(Order.id))
    if shipped is not None:
        chat.start_conversation(
            db,
            shipped.user,
            ConversationStart(
                order_code=shipped.code,
                message="Buenas, ¿me pueden confirmar en qué franja horaria llega el pedido?",
            ),
        )
        created += 1
    # 3) Consulta general, cerrada.
    conv = chat.start_conversation(
        db,
        users["andres@demo.example.com"],
        ConversationStart(message="¿Hacen envíos a municipios cercanos a Pereira?"),
    )
    chat.staff_reply(
        db,
        admin,
        conv.id,
        "Hola, Andrés. Por ahora llegamos a Pereira y otras ciudades principales; "
        "pronto sumaremos más municipios.",
    )
    chat.set_status(db, admin, conv.id, ConversationStatus.closed, None)
    created += 1

    # Fechas: los mensajes quedan distribuidos en los últimos días.
    now = utcnow()
    conversations = list(db.scalars(select(Conversation).order_by(Conversation.id)))
    for index, conversation in enumerate(conversations):
        base = now - timedelta(days=3 - index, hours=2)
        messages = list(
            db.scalars(
                select(Message)
                .where(Message.conversation_id == conversation.id)
                .order_by(Message.id)
            )
        )
        for position, message in enumerate(messages):
            message.created_at = min(now, base + timedelta(minutes=35 * position))
        conversation.created_at = base
        conversation.last_message_at = messages[-1].created_at if messages else base
        if conversation.last_message_from_staff:
            conversation.staff_last_read_at = conversation.last_message_at
        else:
            conversation.customer_last_read_at = conversation.last_message_at
            conversation.staff_last_read_at = None
    db.commit()
    return created


def seed_activity(db: Session) -> dict[str, int]:
    rates = _seed_rates(db)
    if db.scalar(select(func.count()).select_from(Order)):
        return {"tarifas de envío": rates, "pedidos creados": 0}
    users = {
        u.email: u for u in db.scalars(select(User).where(User.email.like("%@demo.example.com")))
    }
    admin = db.scalar(select(User).where(User.role == UserRole.admin).order_by(User.id))
    if len(users) < 6 or admin is None:
        return {"tarifas de envío": rates, "pedidos creados": 0}
    rng = random.Random(7)
    addresses = _seed_addresses(db, users)
    created = _seed_orders(db, users, addresses, admin, rng)
    talks = _seed_conversations(db, users, admin)
    return {
        "tarifas de envío": rates,
        "direcciones": len(addresses),
        "pedidos creados": created,
        "reseñas": db.scalar(select(func.count()).select_from(Review)) or 0,
        "conversaciones": talks,
    }
