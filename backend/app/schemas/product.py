from datetime import datetime
from typing import Annotated, Any

from pydantic import Field

from app.models.product import Condition, FunctionalStatus, ProductStatus
from app.schemas.catalog import CategoryRef
from app.schemas.common import CleanText, Schema

Title = Annotated[CleanText, Field(max_length=100)]
Sku = Annotated[CleanText, Field(max_length=40, pattern=r"^[A-Za-z0-9._-]+$")]


# --- Panel -----------------------------------------------------------------------------------


class ProductCreate(Schema):
    category_id: int
    title: Title | None = None


class ProductUpdate(Schema):
    """Todos los campos son opcionales; solo cambian los enviados (null borra los opcionales)."""

    category_id: int | None = None
    sku: Sku | None = None
    title: Title | None = None
    description: Annotated[CleanText, Field(max_length=5000)] | None = None
    brand: Annotated[CleanText, Field(max_length=40)] | None = None
    model: Annotated[CleanText, Field(max_length=60)] | None = None
    year: Annotated[int, Field(ge=1970, le=2100)] | None = None
    condition: Condition | None = None
    functional_status: FunctionalStatus | None = None
    fault_description: Annotated[CleanText, Field(max_length=500)] | None = None
    price: Annotated[int, Field(ge=1000, le=200_000_000)] | None = None
    compare_at_price: Annotated[int, Field(ge=1000, le=200_000_000)] | None = None
    stock: Annotated[int, Field(ge=0, le=100_000)] | None = None
    attributes: dict[str, Any] | None = None
    warranty_months: Annotated[int, Field(ge=0, le=120)] | None = None
    is_featured: bool | None = None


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


class AdminProduct(Schema):
    """Vista completa para el editor del panel."""

    id: int
    slug: str
    status: ProductStatus
    category_id: int
    category: CategoryRef
    sku: str | None
    title: str | None
    description: str | None
    brand: str | None
    model: str | None
    year: int | None
    condition: Condition | None
    functional_status: FunctionalStatus | None
    fault_description: str | None
    price: int | None
    compare_at_price: int | None
    stock: int
    attributes: dict[str, Any]
    warranty_months: int | None
    is_featured: bool
    images: list[ImageOut]
    views_count: int
    favorites_count: int
    sold_count: int
    rating_avg: float
    rating_count: int
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime
    publish_issues: dict[str, str]
    """Lo que falta para poder publicar (vacío si está listo)."""


class AdminProductRow(Schema):
    id: int
    slug: str
    sku: str | None
    title: str | None
    price: int | None
    stock: int
    status: ProductStatus
    is_featured: bool
    cover: CoverOut | None
    category: CategoryRef
    sold_count: int
    updated_at: datetime


class AdminProductPage(Schema):
    items: list[AdminProductRow]
    total: int
    page: int
    page_size: int
    pages: int
    counts: dict[str, int]


class ImageOrderIn(Schema):
    image_ids: Annotated[list[int], Field(min_length=1, max_length=20)]


class StockIn(Schema):
    stock: Annotated[int, Field(ge=0, le=100_000)]


# --- Tienda ----------------------------------------------------------------------------------


class ProductCard(Schema):
    id: int
    slug: str
    title: str | None
    price: int | None
    compare_at_price: int | None
    condition: Condition | None
    functional_status: FunctionalStatus | None
    in_stock: bool
    stock: int
    cover: CoverOut | None
    images_count: int
    category: CategoryRef
    brand: str | None
    rating_avg: float
    rating_count: int
    is_featured: bool
    warranty_months: int | None
    published_at: datetime | None
    is_favorite: bool = False


class ProductPage(Schema):
    items: list[ProductCard]
    total: int
    page: int
    page_size: int
    pages: int


class ResolvedAttribute(Schema):
    key: str
    label: str
    value: Any
    display: str


class ProductDetail(ProductCard):
    sku: str | None
    description: str | None
    model: str | None
    year: int | None
    fault_description: str | None
    attributes: list[ResolvedAttribute]
    breadcrumbs: list[CategoryRef]
    images: list[ImageOut]
    status: ProductStatus
    max_quantity: int
    """Cuántas unidades se pueden pedir (stock, con tope por pedido)."""


class ReviewOut(Schema):
    id: int
    rating: int
    comment: str | None
    author_name: str
    created_at: datetime


class RatingBreakdown(Schema):
    average: float
    count: int
    stars: dict[int, int]


class ReviewPage(Schema):
    items: list[ReviewOut]
    total: int
    page: int
    page_size: int
    pages: int
    summary: RatingBreakdown


class ImpactOut(Schema):
    items_reused: int
    kg_reused: float
    products_available: int
