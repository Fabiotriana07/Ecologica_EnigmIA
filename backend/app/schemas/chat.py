from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import Field

from app.models.chat import MessageKind, OfferStatus
from app.models.listing import ListingStatus
from app.schemas.common import CleanText, Schema
from app.schemas.listing import CoverOut

Body = Annotated[CleanText, Field(min_length=1, max_length=2000)]


class ConversationStart(Schema):
    listing_id: int
    message: Body


class MessageIn(Schema):
    body: Body


class OfferIn(Schema):
    amount: Annotated[int, Field(ge=1000, le=100_000_000)]
    message: Annotated[CleanText, Field(max_length=500)] | None = None


class OfferOut(Schema):
    id: int
    listing_id: int
    conversation_id: int
    buyer_id: int
    amount: int
    status: OfferStatus
    expires_at: datetime
    responded_at: datetime | None
    created_at: datetime


class OfferCreated(Schema):
    conversation_id: int
    offer: OfferOut


class PartyOut(Schema):
    id: int
    display_name: str
    avatar_url: str | None


class ConversationListing(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    status: ListingStatus
    is_negotiable: bool
    cover: CoverOut | None


class ConversationSummary(Schema):
    id: int
    role: Literal["buyer", "seller"]
    listing: ConversationListing
    other_party: PartyOut
    last_message_preview: str
    last_message_at: datetime
    unread_count: int


class ConversationPermissions(Schema):
    can_send: bool
    can_offer: bool
    can_reserve: bool
    can_unreserve: bool
    can_mark_sold: bool


class ConversationDetail(ConversationSummary):
    permissions: ConversationPermissions
    pending_offer: OfferOut | None
    reserved_for_other_party: bool
    min_offer: int | None


class ConversationPage(Schema):
    items: list[ConversationSummary]
    total: int
    page: int
    page_size: int
    pages: int


class MessageOut(Schema):
    id: int
    conversation_id: int
    sender_id: int | None
    kind: MessageKind
    body: str
    offer: OfferOut | None
    created_at: datetime
    is_mine: bool


class InterestedBuyer(Schema):
    user_id: int
    display_name: str
    avatar_url: str | None
    conversation_id: int
    last_message_at: datetime


class ReserveIn(Schema):
    buyer_id: int | None = None


class NotificationOut(Schema):
    id: int
    type: str
    title: str
    body: str
    link: str | None
    data: dict[str, Any]
    read: bool
    created_at: datetime


class NotificationPage(Schema):
    items: list[NotificationOut]
    total: int
    page: int
    page_size: int
    pages: int
    unread: int


class Counters(Schema):
    unread_messages: int
    unread_notifications: int
