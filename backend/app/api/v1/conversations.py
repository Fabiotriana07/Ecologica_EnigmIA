from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.user import User
from app.schemas.chat import (
    ConversationDetail,
    ConversationPage,
    ConversationStart,
    InterestedBuyer,
    MessageIn,
    MessageOut,
    OfferCreated,
    OfferIn,
    OfferOut,
    ReserveIn,
)
from app.schemas.listing import OwnerListing
from app.services import chat
from app.services import offers as offer_service
from app.services.listings import owner_view

router = APIRouter(tags=["mensajes"])


@router.get("/conversations", response_model=ConversationPage, summary="Mis conversaciones")
def list_conversations(
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationPage:
    return chat.list_conversations(db, user, page, page_size)


@router.post(
    "/conversations",
    response_model=ConversationDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Escribir sobre una publicación (crea o reutiliza la conversación)",
)
@limiter.limit("10/minute", key_func=user_key)
def start_conversation(
    request: Request,
    data: ConversationStart,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationDetail:
    conv = chat.start_conversation(db, user, data.listing_id, data.message)
    return chat.detail(db, conv, user)


@router.get(
    "/conversations/{conversation_id}",
    response_model=ConversationDetail,
    summary="Una conversación",
)
def get_conversation(
    conversation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ConversationDetail:
    return chat.detail(db, chat.get_conversation_for(db, user, conversation_id), user)


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[MessageOut],
    summary="Mensajes (orden ascendente; cursor con before_id o after_id)",
)
def list_messages(
    conversation_id: int,
    before_id: int | None = Query(None, ge=1),
    after_id: int | None = Query(None, ge=0),
    limit: int = Query(30, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MessageOut]:
    messages = chat.list_messages(db, user, conversation_id, before_id, after_id, limit)
    return [chat.message_out(m, user) for m in messages]


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Enviar un mensaje",
)
@limiter.limit("30/minute", key_func=user_key)
def send_message(
    request: Request,
    conversation_id: int,
    data: MessageIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageOut:
    return chat.message_out(chat.send_message(db, user, conversation_id, data.body), user)


@router.post(
    "/conversations/{conversation_id}/read",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Marcar como leída",
)
def mark_read(
    conversation_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    chat.mark_read(db, user, conversation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Ofertas --------------------------------------------------------------------------------


@router.post(
    "/listings/{listing_id}/offers",
    response_model=OfferCreated,
    status_code=status.HTTP_201_CREATED,
    summary="Hacer una oferta",
)
@limiter.limit("10/minute", key_func=user_key)
def create_offer(
    request: Request,
    listing_id: int,
    data: OfferIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OfferCreated:
    offer = offer_service.create_offer(db, user, listing_id, data.amount, data.message)
    return OfferCreated(conversation_id=offer.conversation_id, offer=chat.offer_out(offer))


@router.post("/offers/{offer_id}/accept", response_model=OfferOut, summary="Aceptar oferta")
def accept_offer(
    offer_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OfferOut:
    return chat.offer_out(offer_service.accept_offer(db, user, offer_id))


@router.post("/offers/{offer_id}/reject", response_model=OfferOut, summary="Rechazar oferta")
def reject_offer(
    offer_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OfferOut:
    return chat.offer_out(offer_service.reject_offer(db, user, offer_id))


@router.post("/offers/{offer_id}/withdraw", response_model=OfferOut, summary="Retirar oferta")
def withdraw_offer(
    offer_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OfferOut:
    return chat.offer_out(offer_service.withdraw_offer(db, user, offer_id))


# --- Reservas -------------------------------------------------------------------------------


@router.get(
    "/listings/{listing_id}/interested",
    response_model=list[InterestedBuyer],
    summary="Personas que escribieron sobre mi publicación",
)
def interested(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[InterestedBuyer]:
    return chat.interested_buyers(db, user, listing_id)


@router.post("/listings/{listing_id}/reserve", response_model=OwnerListing, summary="Reservar")
def reserve(
    listing_id: int,
    data: ReserveIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnerListing:
    return owner_view(offer_service.reserve(db, user, listing_id, data.buyer_id))


@router.post(
    "/listings/{listing_id}/unreserve", response_model=OwnerListing, summary="Quitar la reserva"
)
def unreserve(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return owner_view(offer_service.unreserve(db, user, listing_id))
