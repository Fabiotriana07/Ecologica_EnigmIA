from datetime import date, datetime
from typing import Annotated, Any

from pydantic import Field

from app.models.user import UserRole, UserStatus
from app.schemas.catalog import CityOut
from app.schemas.common import CleanText, Schema
from app.schemas.shop import OrderSummary

Reason = Annotated[CleanText, Field(min_length=3, max_length=300)]


class ReasonIn(Schema):
    reason: Reason


class NoteIn(Schema):
    note: Annotated[CleanText, Field(min_length=2, max_length=500)]


class RoleIn(Schema):
    role: UserRole


# --- Pedidos ----------------------------------------------------------------------------------


class AdminOrderRow(OrderSummary):
    customer_name: str
    customer_email: str
    city_name: str
    needs_review: bool


class ShipIn(Schema):
    carrier: Annotated[CleanText, Field(max_length=60)] | None = None
    tracking_number: Annotated[CleanText, Field(max_length=60)] | None = None
    tracking_url: Annotated[str, Field(max_length=300, pattern=r"^https?://")] | None = None


class OrderCounts(Schema):
    counts: dict[str, int]
    needs_review: int


# --- Clientes ---------------------------------------------------------------------------------


class AdminCustomer(Schema):
    id: int
    email: str
    display_name: str
    full_name: str
    phone: str | None
    role: UserRole
    status: UserStatus
    suspended_reason: str | None
    email_verified: bool
    orders_count: int
    total_spent: int
    created_at: datetime
    last_login_at: datetime | None


# --- Envíos -----------------------------------------------------------------------------------


class ShippingRateIn(Schema):
    city_id: int
    price: Annotated[int, Field(ge=0, le=5_000_000)]
    days_min: Annotated[int, Field(ge=0, le=60)] = 1
    days_max: Annotated[int, Field(ge=0, le=60)] = 3
    is_active: bool = True


class ShippingRateOut(Schema):
    id: int
    city: CityOut
    price: int
    days_min: int
    days_max: int
    is_active: bool


# --- Reseñas ----------------------------------------------------------------------------------


class AdminReview(Schema):
    id: int
    rating: int
    comment: str | None
    is_hidden: bool
    author_name: str
    author_email: str
    product_id: int
    product_title: str | None
    order_code: str | None
    created_at: datetime


# --- Categorías y auditoría -------------------------------------------------------------------


class CategoryIn(Schema):
    parent_id: int | None = None
    slug: Annotated[str, Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", min_length=2, max_length=80)]
    name: Annotated[CleanText, Field(min_length=2, max_length=80)]
    icon: Annotated[str, Field(min_length=1, max_length=40)] = "package"
    description: Annotated[CleanText, Field(max_length=300)] | None = None
    attribute_schema: dict[str, Any] = Field(default_factory=lambda: {"fields": []})
    avg_weight_kg: Annotated[float, Field(ge=0, le=2000)] | None = None
    sort_order: int = 0
    is_active: bool = True


class CategoryUpdate(Schema):
    name: Annotated[CleanText, Field(min_length=2, max_length=80)] | None = None
    icon: Annotated[str, Field(min_length=1, max_length=40)] | None = None
    description: Annotated[CleanText, Field(max_length=300)] | None = None
    attribute_schema: dict[str, Any] | None = None
    avg_weight_kg: Annotated[float, Field(ge=0, le=2000)] | None = None
    sort_order: int | None = None
    is_active: bool | None = None


class AdminCategory(Schema):
    id: int
    parent_id: int | None
    slug: str
    name: str
    icon: str
    description: str | None
    attribute_schema: dict[str, Any]
    avg_weight_kg: float | None
    sort_order: int
    is_active: bool
    products_count: int


class AuditOut(Schema):
    id: int
    actor_id: int | None
    actor_name: str | None
    action: str
    entity_type: str
    entity_id: int | None
    meta: dict[str, Any]
    created_at: datetime


# --- Métricas ---------------------------------------------------------------------------------


class DayAmount(Schema):
    day: date
    orders: int
    revenue: int


class CategoryUnits(Schema):
    category: str
    units: int


class LowStockItem(Schema):
    id: int
    title: str | None
    stock: int


class AdminStats(Schema):
    revenue_today: int
    revenue_7d: int
    revenue_30d: int
    orders_30d: int
    average_ticket_30d: int
    to_prepare: int
    to_ship: int
    pending_payment: int
    needs_review: int
    unread_messages: int
    customers_total: int
    customers_new_7d: int
    products_active: int
    out_of_stock: int
    low_stock: list[LowStockItem]
    revenue_per_day: list[DayAmount]
    units_by_category: list[CategoryUnits]
    status_counts: dict[str, int]


class AdminPage[T](Schema):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int
