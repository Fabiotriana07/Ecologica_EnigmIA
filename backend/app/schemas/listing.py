from datetime import datetime
from typing import Annotated, Any

from pydantic import Field

from app.models.listing import Condition, DeliveryOption, FunctionalStatus, ListingStatus
from app.schemas.catalog import CategoryRef, CityOut
from app.schemas.common import CleanText, Schema

Title = Annotated[CleanText, Field(max_length=80)]


class ListingCreate(Schema):
    category_id: int
    title: Title | None = None


class ListingUpdate(Schema):
    """Todos los campos son opcionales; solo se cambian los enviados (null borra los opcionales)."""

    category_id: int | None = None
    title: Title | None = None
    description: Annotated[CleanText, Field(max_length=3000)] | None = None
    brand: Annotated[CleanText, Field(max_length=40)] | None = None
    model: Annotated[CleanText, Field(max_length=60)] | None = None
    year: Annotated[int, Field(ge=1970, le=2100)] | None = None
    condition: Condition | None = None
    functional_status: FunctionalStatus | None = None
    fault_description: Annotated[CleanText, Field(max_length=500)] | None = None
    price: Annotated[int, Field(ge=1000, le=100_000_000)] | None = None
    is_negotiable: bool | None = None
    attributes: dict[str, Any] | None = None
    city_id: int | None = None
    neighborhood: Annotated[CleanText, Field(max_length=60)] | None = None
    delivery_options: Annotated[list[DeliveryOption], Field(max_length=3)] | None = None
    warranty_days: Annotated[int, Field(ge=0, le=365)] | None = None


class ImageOut(Schema):
    id: int
    sm: str
    md: str
    lg: str
    width: int
    height: int
    position: int


class CoverOut(Schema):
    sm: str
    md: str
    width: int
    height: int


class OwnerListing(Schema):
    """Vista completa para quien publica (asistente de edición)."""

    id: int
    slug: str
    status: ListingStatus
    category_id: int
    category: CategoryRef
    title: str | None
    description: str | None
    brand: str | None
    model: str | None
    year: int | None
    condition: Condition | None
    functional_status: FunctionalStatus | None
    fault_description: str | None
    price: int | None
    previous_price: int | None
    is_negotiable: bool
    attributes: dict[str, Any]
    city: CityOut | None
    neighborhood: str | None
    delivery_options: list[DeliveryOption]
    warranty_days: int | None
    images: list[ImageOut]
    views_count: int
    favorites_count: int
    hidden_reason: str | None
    published_at: datetime | None
    expires_at: datetime | None
    created_at: datetime
    updated_at: datetime
    publish_issues: dict[str, str]
    """Lo que falta para poder publicar (vacío si está lista)."""


class MyListingItem(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    status: ListingStatus
    cover: CoverOut | None
    images_count: int
    views_count: int
    favorites_count: int
    conversations_count: int
    category: CategoryRef
    hidden_reason: str | None
    published_at: datetime | None
    expires_at: datetime | None
    updated_at: datetime


class MyListingsOut(Schema):
    items: list[MyListingItem]
    total: int
    page: int
    page_size: int
    pages: int
    counts: dict[str, int]


class ImageOrderIn(Schema):
    image_ids: Annotated[list[int], Field(min_length=1, max_length=20)]
