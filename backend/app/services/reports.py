"""Reportes de la comunidad (publicaciones, usuarios, mensajes y reseñas)."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.models.chat import Message
from app.models.listing import Listing, ListingStatus
from app.models.moderation import Report, ReportStatus, ReportTarget
from app.models.sale import Review
from app.models.user import User, UserStatus
from app.schemas.admin import ReportIn


def target_owner_id(db: Session, target_type: ReportTarget, target_id: int) -> int | None:
    """Usuario responsable del contenido reportado (None si no existe)."""
    if target_type == ReportTarget.listing:
        listing = db.get(Listing, target_id)
        if listing is None or listing.status in (ListingStatus.deleted, ListingStatus.draft):
            return None
        return listing.seller_id
    if target_type == ReportTarget.user:
        user = db.get(User, target_id)
        return user.id if user and user.status != UserStatus.deleted else None
    if target_type == ReportTarget.message:
        message = db.get(Message, target_id)
        return message.sender_id if message else None
    review = db.get(Review, target_id)
    return review.reviewer_id if review else None


def _can_see_message(db: Session, reporter: User, message_id: int) -> bool:
    message = db.get(Message, message_id)
    if message is None:
        return False
    from app.models.chat import Conversation

    conv = db.get(Conversation, message.conversation_id)
    return conv is not None and reporter.id in (conv.buyer_id, conv.seller_id)


def create_report(db: Session, reporter: User, data: ReportIn) -> Report:
    owner = target_owner_id(db, data.target_type, data.target_id)
    if owner is None:
        raise NotFound("No encontramos lo que quieres reportar.")
    if data.target_type == ReportTarget.message and not _can_see_message(
        db, reporter, data.target_id
    ):
        raise NotFound("No encontramos lo que quieres reportar.")
    if owner == reporter.id:
        raise Conflict("No puedes reportar tu propio contenido.")
    existing = db.scalar(
        select(Report.id).where(
            Report.reporter_id == reporter.id,
            Report.target_type == data.target_type,
            Report.target_id == data.target_id,
            Report.status == ReportStatus.open,
        )
    )
    if existing:
        raise Conflict("Ya reportaste esto. Nuestro equipo lo está revisando.")
    report = Report(
        reporter_id=reporter.id,
        target_type=data.target_type,
        target_id=data.target_id,
        reason=data.reason,
        details=data.details or None,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report
