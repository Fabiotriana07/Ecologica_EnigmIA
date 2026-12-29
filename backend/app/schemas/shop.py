from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, EmailStr, Field

from app.models.shop import OrderStatus, PaymentStatus
from app.schemas.catalog import CityOut
from app.schemas.common import CleanText, Schema, normalize_phone
from app.schemas.product import CoverOut


def _required_phone(value: str) -> str:
    phone = normalize_phone(value)
    if phone is None:
        raise ValueError("Escribe un celular de contacto.")
    return phone


RequiredPhone = Annotated[str, AfterValidator(_required_phone)]


# --- Direcciones y envíos ---------------------------------------------------------------------


class ShippingOption(Schema):
    price: int
    days_min: int
    days_max: int


class ShippingCityOut(Schema):
    city: CityOut
    price: int
    days_min: int
    days_max: int


class AddressIn(Schema):
    label: Annotated[CleanText, Field(max_length=40)] | None = None
    recipient_name: Annotated[CleanText, Field(min_length=3, max_length=80)]
    phone: RequiredPhone
    city_id: int
    address_line: Annotated[CleanText, Field(min_length=5, max_length=120)]
    address_extra: Annotated[CleanText, Field(max_length=80)] | None = None
    neighborhood: Annotated[CleanText, Field(max_length=60)] | None = None
    notes: Annotated[CleanText, Field(max_length=200)] | None = None
    is_default: bool = False


class AddressOut(Schema):
    id: int
    label: str | None
    recipient_name: str
    phone: str
    city: CityOut
    address_line: str
    address_extra: str | None
    neighborhood: str | None
    notes: str | None
    is_default: bool
    shipping: ShippingOption | None
    """Tarifa a esa ciudad; null si la tienda no entrega allá."""


# --- Carrito y cotización ---------------------------------------------------------------------


class CartLineIn(Schema):
    product_id: int
    quantity: Annotated[int, Field(ge=1, le=99)]


Items = Annotated[list[CartLineIn], Field(min_length=1, max_length=50)]


class QuoteIn(Schema):
    items: Items
    city_id: int | None = None


class QuoteLine(Schema):
    product_id: int
    slug: str
    title: str
    cover: CoverOut | None
    unit_price: int
    compare_at_price: int | None
    quantity: int
    line_total: int
    max_quantity: int
    issue: str | None
    """Por qué no se puede comprar tal cual (agotado, menos unidades…), o null."""


class QuoteOut(Schema):
    lines: list[QuoteLine]
    subtotal: int
    shipping: ShippingOption | None
    shipping_available: bool | None
    """null si todavía no se eligió ciudad."""
    total: int
    item_count: int
    can_checkout: bool
    issues: list[str]


# --- Pedidos ----------------------------------------------------------------------------------


class OrderCreate(Schema):
    items: Items
    address_id: int
    customer_note: Annotated[CleanText, Field(max_length=300)] | None = None


class MyReviewOut(Schema):
    id: int
    rating: int
    comment: str | None
    created_at: datetime


class OrderItemOut(Schema):
    id: int
    product_id: int | None
    slug: str | None
    title: str
    image: str | None
    condition: str | None
    unit_price: int
    quantity: int
    line_total: int
    can_review: bool
    review: MyReviewOut | None


class OrderEventOut(Schema):
    id: int
    type: str
    message: str
    created_at: datetime


class PaymentOut(Schema):
    reference: str
    provider: str
    status: PaymentStatus
    payment_method: str | None
    created_at: datetime


class OrderAddressOut(Schema):
    recipient_name: str
    phone: str
    city_name: str
    department_name: str
    address_line: str
    address_extra: str | None
    neighborhood: str | None
    notes: str | None


class OrderSummary(Schema):
    code: str
    status: OrderStatus
    total: int
    item_count: int
    first_item_title: str
    cover: str | None
    created_at: datetime
    paid_at: datetime | None
    shipped_at: datetime | None
    delivered_at: datetime | None
    payment_expires_at: datetime | None


class OrderDetail(OrderSummary):
    subtotal: int
    shipping_cost: int
    items: list[OrderItemOut]
    address: OrderAddressOut
    customer_note: str | None
    events: list[OrderEventOut]
    payments: list[PaymentOut]
    carrier: str | None
    tracking_number: str | None
    tracking_url: str | None
    cancel_reason: str | None
    cancelled_at: datetime | None
    can_pay: bool
    can_cancel: bool
    needs_review: bool = False
    """Solo en el panel: un pago o reembolso por revisar."""


class OrderPage(Schema):
    items: list[OrderSummary]
    total: int
    page: int
    page_size: int
    pages: int


class CheckoutAction(Schema):
    """A dónde mandar al cliente para pagar (formulario GET de la pasarela)."""

    provider: str
    url: str
    method: Literal["GET"] = "GET"
    params: dict[str, str]


class OrderCreated(Schema):
    order: OrderDetail
    checkout: CheckoutAction


class PaymentSyncIn(Schema):
    transaction_id: Annotated[str, Field(min_length=1, max_length=80)]


class SimulatedPaymentIn(Schema):
    outcome: Literal["approved", "declined"]


class SimulatedPaymentOut(Schema):
    transaction_id: str
    redirect_url: str


class TrackIn(Schema):
    code: Annotated[CleanText, Field(min_length=4, max_length=16)]
    email: EmailStr


class TrackOut(Schema):
    code: str
    status: OrderStatus
    created_at: datetime
    item_count: int
    city_name: str
    events: list[OrderEventOut]
    carrier: str | None
    tracking_number: str | None
    tracking_url: str | None


class ReviewIn(Schema):
    rating: Annotated[int, Field(ge=1, le=5)]
    comment: Annotated[CleanText, Field(max_length=800)] | None = None
