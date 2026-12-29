"""La semilla de demo: contenido coherente e idempotencia."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.models.chat import Conversation, Message, Offer, OfferStatus
from app.models.listing import Listing, ListingStatus
from app.models.moderation import Report, ReportStatus
from app.models.sale import Review, Sale
from app.models.user import User
from app.seed import runner


def _count(db: Session, stmt) -> int:  # type: ignore[no-untyped-def]
    return db.scalar(select(func.count()).select_from(stmt.subquery())) or 0


def test_seed_creates_demo_activity_and_is_idempotent(db: Session) -> None:
    runner.run(db)

    demo = _count(db, select(User).where(User.email.like("%@demo.example.com")))
    assert demo == 6
    assert _count(db, select(Listing)) >= 50
    assert _count(db, select(Conversation)) >= 10
    assert _count(db, select(Sale).where(Sale.buyer_id.is_not(None))) == 6
    assert _count(db, select(Review)) == 10
    assert _count(db, select(Offer).where(Offer.status == OfferStatus.pending)) == 2
    assert _count(db, select(Report).where(Report.status == ReportStatus.open)) == 3

    # Toda publicación vendida tiene su venta registrada.
    orphan = select(Listing).where(
        Listing.status == ListingStatus.sold,
        ~select(Sale.id).where(Sale.listing_id == Listing.id).exists(),
    )
    assert _count(db, orphan) == 0

    # Las fechas corridas hacia atrás nunca quedan en el futuro.
    assert _count(db, select(Message).where(Message.created_at > utcnow())) == 0

    # La reputación guardada coincide con las reseñas.
    for user in db.scalars(select(User).where(User.rating_count > 0)):
        reviews = list(db.scalars(select(Review.rating).where(Review.reviewee_id == user.id)))
        assert user.rating_count == len(reviews)
        assert user.rating_avg == round(sum(reviews) / len(reviews), 2)

    before = (
        _count(db, select(Conversation)),
        _count(db, select(Listing)),
        _count(db, select(Report)),
    )
    runner.run(db)
    after = (
        _count(db, select(Conversation)),
        _count(db, select(Listing)),
        _count(db, select(Report)),
    )
    assert before == after
