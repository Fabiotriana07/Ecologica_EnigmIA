"""Reseñas de compradores verificados: una por producto comprado, con el pedido entregado."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, InvalidStateTransition, NotFound
from app.models.product import Product
from app.models.review import Review
from app.models.shop import OrderStatus
from app.models.user import User
from app.schemas.product import RatingBreakdown, ReviewOut, ReviewPage
from app.schemas.shop import ReviewIn
from app.services import audit
from app.services.orders import get_customer_order
from app.services.pagination import paginate


def recalc_rating(db: Session, product_id: int) -> None:
    db.flush()
    avg, count = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.product_id == product_id, Review.is_hidden.is_(False)
        )
    ).one()
    product = db.get(Product, product_id)
    if product is not None:
        product.rating_avg = round(float(avg or 0), 2)
        product.rating_count = int(count or 0)


def create_review(db: Session, user: User, code: str, item_id: int, data: ReviewIn) -> Review:
    order = get_customer_order(db, user, code)
    item = next((i for i in order.items if i.id == item_id), None)
    if item is None:
        raise NotFound("No encontramos ese producto en tu pedido.")
    if order.status != OrderStatus.delivered:
        raise InvalidStateTransition("Podrás calificar cuando recibas el pedido.")
    if item.product_id is None:
        raise Conflict("Este producto ya no está en la tienda.")
    if db.scalar(select(Review.id).where(Review.order_item_id == item.id)):
        raise Conflict("Ya calificaste este producto.")
    review = Review(
        product_id=item.product_id,
        order_item_id=item.id,
        user_id=user.id,
        rating=data.rating,
        comment=data.comment or None,
    )
    db.add(review)
    recalc_rating(db, item.product_id)
    db.commit()
    db.refresh(review)
    return review


def _author(user: User) -> str:
    # Nombre visible e inicial del apellido: suficiente para dar confianza sin exponer de más.
    parts = user.full_name.split()
    initial = f" {parts[-1][0]}." if len(parts) > 1 else ""
    return f"{user.display_name}{initial}"


def product_reviews(db: Session, product_id: int, page: int, page_size: int) -> ReviewPage:
    stmt = (
        select(Review)
        .where(Review.product_id == product_id, Review.is_hidden.is_(False))
        .order_by(Review.created_at.desc(), Review.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    stars = dict.fromkeys(range(1, 6), 0)
    for rating, n in db.execute(
        select(Review.rating, func.count())
        .where(Review.product_id == product_id, Review.is_hidden.is_(False))
        .group_by(Review.rating)
    ):
        stars[int(rating)] = n
    count = sum(stars.values())
    average = round(sum(k * v for k, v in stars.items()) / count, 1) if count else 0.0
    return ReviewPage(
        items=[
            ReviewOut(
                id=r.id,
                rating=r.rating,
                comment=r.comment,
                author_name=_author(r.user),
                created_at=r.created_at,
            )
            for r in items
        ],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        summary=RatingBreakdown(average=average, count=count, stars=stars),
    )


def set_hidden(db: Session, admin: User, review_id: int, hidden: bool, ip: str | None) -> Review:
    review = db.get(Review, review_id)
    if review is None:
        raise NotFound("No encontramos esa reseña.")
    review.is_hidden = hidden
    recalc_rating(db, review.product_id)
    audit.record(db, admin, "review.hide" if hidden else "review.restore", "review", review.id, ip)
    db.commit()
    db.refresh(review)
    return review
