"""Ventas, reseñas y reputación (ESPECIFICACION.md §5.8)."""

from datetime import datetime, timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import Conflict, NotFound, ValidationFailed
from app.models.catalog import Category
from app.models.listing import Listing, ListingStatus
from app.models.sale import Review, RevieweeRole, Sale
from app.models.user import User
from app.schemas.chat import PartyOut
from app.schemas.public import ReviewOut, ReviewPage
from app.schemas.sale import MyReviewOut, SaleListing, SaleOut, SalePage
from app.services import chat, notifications
from app.services.listings import check_transition, cover_out, get_owned_listing
from app.services.offers import reject_other_offers
from app.services.pagination import paginate
from app.services.public_listings import clear_impact_cache
from app.utils.money import format_cop

S = ListingStatus


def mark_sold(
    db: Session, seller: User, listing_id: int, buyer_id: int | None, final_price: int
) -> Sale:
    listing = get_owned_listing(db, seller, listing_id)
    check_transition(listing, "mark_sold")
    conv = None
    if buyer_id is not None:
        conv = chat.conversation_between(db, listing.id, buyer_id)
        if conv is None:
            raise ValidationFailed(
                fields={"buyer_id": "Elige a alguien que te haya escrito por esta publicación."}
            )
    now = utcnow()
    sale = Sale(
        listing_id=listing.id,
        seller_id=seller.id,
        buyer_id=buyer_id,
        final_price=final_price,
        created_at=now,
    )
    db.add(sale)
    listing.status = S.sold
    listing.sold_at = now
    listing.reserved_for_id = None
    seller.sales_count += 1
    reject_other_offers(db, listing, None, "la publicación ya se vendió.")
    db.flush()

    if conv is not None and buyer_id is not None:
        chat.system_message(
            db,
            conv,
            f"Venta registrada por {format_cop(final_price)}. ¡Gracias por darle una segunda vida! "
            "Ya pueden calificarse.",
            actor=seller,
        )
        notifications.notify(
            db,
            buyer_id,
            "sale_completed",
            "¡Compra registrada!",
            f"{seller.display_name} registró la venta de «{listing.title}». Cuéntanos cómo te fue.",
            "/cuenta/compras",
            sale_id=sale.id,
        )
        notifications.notify(
            db,
            seller.id,
            "sale_completed",
            "Venta registrada",
            f"Califica a {conv.buyer.display_name} por la compra de «{listing.title}».",
            "/cuenta/ventas",
            sale_id=sale.id,
        )
    db.commit()
    clear_impact_cache()
    db.refresh(sale)
    return sale


# --- Reseñas --------------------------------------------------------------------------------


def recalc_reputation(db: Session, user_id: int) -> None:
    db.flush()  # la sesión no hace autoflush: incluir cambios pendientes (p. ej. ocultar)
    avg, count = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.reviewee_id == user_id, Review.is_hidden.is_(False)
        )
    ).one()
    user = db.get(User, user_id)
    if user is not None:
        user.rating_avg = round(float(avg or 0), 2)
        user.rating_count = int(count or 0)


def _deadline(sale: Sale) -> datetime:
    return sale.created_at + timedelta(days=settings.review_window_days)


def create_review(
    db: Session, user: User, sale_id: int, rating: int, comment: str | None
) -> Review:
    sale = db.get(Sale, sale_id)
    if sale is None or sale.buyer_id is None or user.id not in (sale.seller_id, sale.buyer_id):
        raise NotFound("No encontramos esa venta.")
    if utcnow() > _deadline(sale):
        raise Conflict("El plazo para calificar esta venta ya terminó.")
    existing = db.scalar(
        select(Review.id).where(Review.sale_id == sale.id, Review.reviewer_id == user.id)
    )
    if existing:
        raise Conflict("Ya calificaste esta venta.")
    is_seller = user.id == sale.seller_id
    reviewee_id = sale.buyer_id if is_seller else sale.seller_id
    review = Review(
        sale_id=sale.id,
        reviewer_id=user.id,
        reviewee_id=reviewee_id,
        reviewee_role=RevieweeRole.buyer if is_seller else RevieweeRole.seller,
        rating=rating,
        comment=comment or None,
    )
    db.add(review)
    db.flush()
    recalc_reputation(db, reviewee_id)
    notifications.notify(
        db,
        reviewee_id,
        "review_received",
        f"Recibiste {rating} {'estrella' if rating == 1 else 'estrellas'}",
        f"{user.display_name} te calificó por «{sale.listing.title}».",
        f"/u/{reviewee_id}",
        review_id=review.id,
    )
    db.commit()
    db.refresh(review)
    return review


def _review_brief(review: Review | None) -> MyReviewOut | None:
    if review is None:
        return None
    return MyReviewOut(
        id=review.id, rating=review.rating, comment=review.comment, created_at=review.created_at
    )


def sale_out(sale: Sale, user: User) -> SaleOut:
    is_seller = user.id == sale.seller_id
    other = sale.buyer if is_seller else sale.seller
    mine = next((r for r in sale.reviews if r.reviewer_id == user.id), None)
    theirs = next((r for r in sale.reviews if r.reviewer_id != user.id and not r.is_hidden), None)
    deadline = _deadline(sale)
    if sale.buyer_id is None:
        status = "unavailable"
    elif mine is not None:
        status = "done"
    elif utcnow() > deadline:
        status = "expired"
    else:
        status = "pending"
    return SaleOut(
        id=sale.id,
        role="seller" if is_seller else "buyer",
        listing=SaleListing(
            id=sale.listing.id,
            slug=sale.listing.slug,
            title=sale.listing.title,
            cover=cover_out(sale.listing),
        ),
        other_party=PartyOut(
            id=other.id, display_name=other.display_name, avatar_url=other.avatar_sm_url
        )
        if other is not None
        else None,
        final_price=sale.final_price,
        created_at=sale.created_at,
        review_status=status,
        review_deadline=deadline if sale.buyer_id else None,
        my_review=_review_brief(mine),
        their_review=_review_brief(theirs),
    )


def my_sales(db: Session, user: User, as_seller: bool, page: int, page_size: int) -> SalePage:
    column = Sale.seller_id if as_seller else Sale.buyer_id
    stmt = select(Sale).where(column == user.id).order_by(Sale.created_at.desc(), Sale.id.desc())
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return SalePage(
        items=[sale_out(s, user) for s in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def reviews_for_user(db: Session, user_id: int, page: int, page_size: int) -> ReviewPage:
    stmt = (
        select(Review)
        .where(Review.reviewee_id == user_id, Review.is_hidden.is_(False))
        .order_by(Review.created_at.desc(), Review.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    return ReviewPage(
        items=[
            ReviewOut(
                id=r.id,
                rating=r.rating,
                comment=r.comment,
                reviewer_name=r.reviewer.display_name,
                reviewer_avatar_url=r.reviewer.avatar_sm_url,
                reviewee_role=r.reviewee_role.value,
                listing_title=r.sale.listing.title,
                created_at=r.created_at,
            )
            for r in items
        ],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def reused_totals(db: Session) -> tuple[int, float]:
    count, kg = db.execute(
        select(func.count(Sale.id), func.coalesce(func.sum(Category.avg_weight_kg), 0.0))
        .join(Listing, Listing.id == Sale.listing_id)
        .join(Category, Category.id == Listing.category_id)
    ).one()
    return int(count or 0), float(kg or 0.0)


def items_reused_by(db: Session, user_id: int) -> int:
    return (
        db.scalar(
            select(func.count(Sale.id)).where(
                or_(Sale.seller_id == user_id, Sale.buyer_id == user_id)
            )
        )
        or 0
    )
