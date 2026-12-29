from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.user import User
from app.schemas.chat import (
    ConversationPage,
    ConversationStart,
    ConversationSummary,
    MessageIn,
    MessageOut,
)
from app.services import chat

router = APIRouter(prefix="/conversations", tags=["mensajes"])


@router.get("", response_model=ConversationPage, summary="Mis conversaciones con la tienda")
def my_conversations(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationPage:
    return chat.customer_conversations(db, user, page, page_size)


@router.post(
    "",
    response_model=ConversationSummary,
    status_code=status.HTTP_201_CREATED,
    summary="Escribirle a la tienda",
)
@limiter.limit("10/minute", key_func=user_key)
def start(
    request: Request,
    data: ConversationStart,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationSummary:
    return chat.summary(chat.start_conversation(db, user, data), staff=False)


@router.get("/{conversation_id}", response_model=ConversationSummary, summary="Una conversación")
def get_one(
    conversation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ConversationSummary:
    return chat.summary(chat.get_customer_conversation(db, user, conversation_id), staff=False)


@router.get(
    "/{conversation_id}/messages",
    response_model=list[MessageOut],
    summary="Mensajes (after_id para traer los nuevos; before_id para los anteriores)",
)
def messages(
    conversation_id: int,
    before_id: int | None = None,
    after_id: int | None = None,
    limit: int = Query(30, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MessageOut]:
    conv = chat.get_customer_conversation(db, user, conversation_id)
    return [
        chat.message_out(m, user) for m in chat.list_messages(db, conv, before_id, after_id, limit)
    ]


@router.post(
    "/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Enviar un mensaje",
)
@limiter.limit("30/minute", key_func=user_key)
def send(
    request: Request,
    conversation_id: int,
    data: MessageIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageOut:
    return chat.message_out(chat.customer_send(db, user, conversation_id, data.body), user)


@router.post(
    "/{conversation_id}/read", status_code=status.HTTP_204_NO_CONTENT, summary="Marcar leída"
)
def mark_read(
    conversation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    chat.mark_read_customer(db, user, conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
