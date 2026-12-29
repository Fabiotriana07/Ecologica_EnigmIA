from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.chat import Counters, NotificationPage
from app.services import chat, notifications

router = APIRouter(tags=["notificaciones"])


@router.get("/notifications", response_model=NotificationPage, summary="Mis notificaciones")
def list_notifications(
    unread_only: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NotificationPage:
    return notifications.list_notifications(db, user, unread_only, page, page_size)


@router.post(
    "/notifications/read-all",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Marcar todas como leídas",
)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    notifications.mark_all_read(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/notifications/{notification_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Marcar una como leída",
)
def read_one(
    notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    notifications.mark_read(db, user, notification_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me/counters", response_model=Counters, summary="Contadores para el header")
def counters(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Counters:
    return Counters(
        unread_messages=chat.unread_for_staff(db)
        if user.is_admin
        else chat.unread_for_customer(db, user),
        unread_notifications=notifications.unread_count(db, user),
    )
