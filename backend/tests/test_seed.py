"""La semilla de demo: contenido coherente e idempotencia."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.chat import Conversation
from app.models.product import Product, ProductStatus
from app.models.review import Review
from app.models.shop import Order, OrderEvent, OrderStatus, ShippingRate
from app.models.user import User
from app.seed import runner


def _count(db: Session, stmt: Any) -> int:
    return db.scalar(select(func.count()).select_from(stmt.subquery())) or 0


def test_seed_creates_store_demo_and_is_idempotent(db: Session) -> None:
    runner.run(db)

    assert _count(db, select(User).where(User.email.like("%@demo.example.com"))) == 6
    assert _count(db, select(Product).where(Product.status == ProductStatus.active)) >= 45
    assert _count(db, select(ShippingRate)) >= 10
    statuses = set(db.scalars(select(Order.status).distinct()))
    assert statuses == set(OrderStatus)
    assert _count(db, select(Review)) >= 5
    assert _count(db, select(Conversation)) == 3

    # Las fechas corridas hacia atrás nunca quedan en el futuro.
    assert _count(db, select(OrderEvent).where(OrderEvent.created_at > utcnow())) == 0
    # La calificación guardada coincide con las reseñas.
    for product in db.scalars(select(Product).where(Product.rating_count > 0)):
        ratings = list(db.scalars(select(Review.rating).where(Review.product_id == product.id)))
        assert product.rating_count == len(ratings)
        assert product.rating_avg == round(sum(ratings) / len(ratings), 2)

    before = (_count(db, select(Order)), _count(db, select(Product)), _count(db, select(Review)))
    runner.run(db)
    after = (_count(db, select(Order)), _count(db, select(Product)), _count(db, select(Review)))
    assert before == after
