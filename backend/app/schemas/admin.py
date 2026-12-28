from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import Field

from app.models.listing import ListingStatus
from app.models.moderation import ReportReason, ReportStatus, ReportTarget
from app.models.user import UserRole, UserStatus
from app.schemas.common import CleanText, Schema
from app.schemas.listing import CoverOut

Reason = Annotated[CleanText, Field(min_length=3, max_length=300)]


class ReportIn(Schema):
    target_type: ReportTarget
    target_id: int
    reason: ReportReason
    details: Annotated[CleanText, Field(max_length=1000)] | None = None


class ReportCreated(Schema):
    id: int
    status: ReportStatus


class TargetSummary(Schema):
    label: str
    link: str | None
    owner_id: int | None
    owner_name: str | None
    status: str | None
    excerpt: str | None


class AdminReport(Schema):
    id: int
    target_type: ReportTarget
    target_id: int
    reason: ReportReason
    details: str | None
    status: ReportStatus
    reporter_id: int
    reporter_name: str
    resolution_note: str | None
    created_at: datetime
    resolved_at: datetime | None
    target: TargetSummary
    open_reports_on_target: int


class ResolveIn(Schema):
    status: Literal["resolved", "dismissed"]
    resolution_note: Annotated[CleanText, Field(max_length=500)] | None = None
    action: Literal["none", "hide_target", "suspend_user"] = "none"


class AdminListing(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    status: ListingStatus
    cover: CoverOut | None
    seller_id: int
    seller_name: str
    category: str
    hidden_reason: str | None
    created_at: datetime
    published_at: datetime | None


class AdminUser(Schema):
    id: int
    email: str
    display_name: str
    full_name: str
    role: UserRole
    status: UserStatus
    suspended_reason: str | None
    email_verified: bool
    active_listings: int
    sales_count: int
    rating_avg: float
    rating_count: int
    created_at: datetime
    last_login_at: datetime | None


class AdminReview(Schema):
    id: int
    rating: int
    comment: str | None
    is_hidden: bool
    reviewer_name: str
    reviewee_id: int
    reviewee_name: str
    created_at: datetime


class ReasonIn(Schema):
    reason: Reason


class RoleIn(Schema):
    role: UserRole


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
    listings_count: int


class AuditOut(Schema):
    id: int
    actor_id: int | None
    actor_name: str | None
    action: str
    entity_type: str
    entity_id: int | None
    meta: dict[str, Any]
    created_at: datetime


class DayCount(Schema):
    day: date
    count: int


class CategoryCount(Schema):
    category: str
    count: int


class AdminStats(Schema):
    users_total: int
    users_new_7d: int
    listings_active: int
    sales_30d: int
    reports_open: int
    kg_reused: float
    listings_per_day: list[DayCount]
    active_by_category: list[CategoryCount]


class AdminPage[T](Schema):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int
