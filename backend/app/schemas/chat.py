from datetime import datetime
from typing import Annotated, Any

from pydantic import Field

from app.models.chat import ConversationStatus
from app.schemas.common import CleanText, Schema
from app.schemas.product import CoverOut

Body = Annotated[CleanText, Field(min_length=1, max_length=2000)]


class ConversationStart(Schema):
    """Escribirle a la tienda sobre un producto, un pedido o algo general."""

    product_id: int | None = None
    order_code: Annotated[str, Field(max_length=16)] | None = None
    subject: Annotated[CleanText, Field(max_length=120)] | None = None
    message: Body


class MessageIn(Schema):
    body: Body


class ConversationProduct(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    cover: CoverOut | None


class ConversationCustomer(Schema):
    id: int
    display_name: str
    email: str


class ConversationSummary(Schema):
    id: int
    subject: str
    status: ConversationStatus
    product: ConversationProduct | None
    order_code: str | None
    last_message_preview: str
    last_message_at: datetime
    last_message_from_staff: bool
    unread: bool
    customer: ConversationCustomer | None = None
    """Solo en el panel."""


class ConversationPage(Schema):
    items: list[ConversationSummary]
    total: int
    page: int
    page_size: int
    pages: int


class MessageOut(Schema):
    id: int
    conversation_id: int
    body: str
    from_staff: bool
    author_name: str
    created_at: datetime
    is_mine: bool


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
    cart_hint: int = 0
