from datetime import datetime
from typing import Any

from pydantic import Field

from app.models.listing import Condition, DeliveryOption, FunctionalStatus, ListingStatus
from app.schemas.catalog import CategoryRef, CityOut
from app.schemas.common import Schema
from app.schemas.listing import CoverOut, ImageOut


class ListingCard(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    previous_price: int | None
    is_negotiable: bool
    condition: Condition | None
    functional_status: FunctionalStatus | None
    status: ListingStatus
    cover: CoverOut | None
    images_count: int
    city: CityOut | None
    category: CategoryRef
    published_at: datetime | None
    is_favorite: bool = False


class ListingPage(Schema):
    items: list[ListingCard]
    total: int
    page: int
    page_size: int
    pages: int


class ResolvedAttribute(Schema):
    key: str
    label: str
    value: Any
    display: str


class SellerOut(Schema):
    id: int
    display_name: str
    avatar_url: str | None
    city: str | None
    member_since: datetime
    rating_avg: float
    rating_count: int
    sales_count: int
    active_listings: int
    badges: list[str] = Field(default_factory=list)


class ListingPermissions(Schema):
    can_contact: bool
    can_offer: bool
    can_favorite: bool
    can_edit: bool
    can_report: bool


class ListingDetail(ListingCard):
    description: str | None
    brand: str | None
    model: str | None
    year: int | None
    fault_description: str | None
    attributes: list[ResolvedAttribute]
    breadcrumbs: list[CategoryRef]
    delivery_options: list[DeliveryOption]
    warranty_days: int | None
    neighborhood: str | None
    images: list[ImageOut]
    seller: SellerOut
    views_count: int
    favorites_count: int
    is_owner: bool
    permissions: ListingPermissions
    whatsapp_url: str | None
    expires_at: datetime | None = None
    hidden_reason: str | None = None
    sold_at: datetime | None = None


class PublicProfile(SellerOut):
    bio: str | None
    items_reused: int


class ReviewOut(Schema):
    id: int
    rating: int
    comment: str | None
    reviewer_name: str
    reviewer_avatar_url: str | None
    reviewee_role: str
    listing_title: str | None
    created_at: datetime


class ReviewPage(Schema):
    items: list[ReviewOut]
    total: int
    page: int
    page_size: int
    pages: int


class ImpactOut(Schema):
    items_reused: int
    kg_reused: float
    active_listings: int
