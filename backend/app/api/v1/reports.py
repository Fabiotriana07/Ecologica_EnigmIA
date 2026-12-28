from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.user import User
from app.schemas.admin import ReportCreated, ReportIn
from app.services import reports as report_service

router = APIRouter(tags=["reportes"])


@router.post(
    "/reports",
    response_model=ReportCreated,
    status_code=status.HTTP_201_CREATED,
    summary="Reportar una publicación, un usuario, un mensaje o una reseña",
)
@limiter.limit("10/hour", key_func=user_key)
def create_report(
    request: Request,
    data: ReportIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReportCreated:
    report = report_service.create_report(db, user, data)
    return ReportCreated(id=report.id, status=report.status)
