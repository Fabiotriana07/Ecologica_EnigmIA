from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import JSON, CheckConstraint, Date, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, utcnow
from app.models.base import TimestampMixin, str_enum
from app.models.catalog import Category
from app.storage.urls import media_url


class ProductStatus(StrEnum):
    draft = "draft"
    active = "active"
    archived = "archived"


class Condition(StrEnum):
    new = "new"
    like_new = "like_new"
    good = "good"
    fair = "fair"
    for_parts = "for_parts"


class FunctionalStatus(StrEnum):
    working = "working"
    partially_working = "partially_working"
    not_working = "not_working"


class Product(TimestampMixin, Base):
    """Un producto de la tienda. En borrador puede estar incompleto; se valida al publicar."""

    __tablename__ = "products"
    __table_args__ = (
        Index("ix_products_status_published", "status", "published_at"),
        Index("ix_products_status_category_published", "status", "category_id", "published_at"),
        Index("ix_products_status_price", "status", "price"),
        Index("ix_products_status_featured", "status", "is_featured"),
        CheckConstraint("stock >= 0", name="stock_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"))
    sku: Mapped[str | None] = mapped_column(String(40), unique=True)

    title: Mapped[str | None] = mapped_column(String(100))
    slug: Mapped[str] = mapped_column(String(120), default="producto")
    description: Mapped[str | None] = mapped_column(Text)
    brand: Mapped[str | None] = mapped_column(String(40))
    model: Mapped[str | None] = mapped_column(String(60))
    year: Mapped[int | None]
    condition: Mapped[Condition | None] = mapped_column(str_enum(Condition))
    functional_status: Mapped[FunctionalStatus | None] = mapped_column(str_enum(FunctionalStatus))
    fault_description: Mapped[str | None] = mapped_column(String(500))

    price: Mapped[int | None]
    compare_at_price: Mapped[int | None]
    price_dropped_at: Mapped[datetime | None]
    stock: Mapped[int] = mapped_column(default=0)
    attributes: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    warranty_months: Mapped[int | None]
    is_featured: Mapped[bool] = mapped_column(default=False)

    status: Mapped[ProductStatus] = mapped_column(
        str_enum(ProductStatus), default=ProductStatus.draft
    )
    published_at: Mapped[datetime | None]

    views_count: Mapped[int] = mapped_column(default=0)
    favorites_count: Mapped[int] = mapped_column(default=0)
    sold_count: Mapped[int] = mapped_column(default=0)
    rating_avg: Mapped[float] = mapped_column(default=0.0)
    rating_count: Mapped[int] = mapped_column(default=0)

    category: Mapped[Category] = relationship(lazy="joined")
    images: Mapped[list["ProductImage"]] = relationship(
        back_populates="product",
        order_by="ProductImage.position",
        cascade="all, delete-orphan",
    )

    @property
    def cover(self) -> "ProductImage | None":
        return self.images[0] if self.images else None

    @property
    def in_stock(self) -> bool:
        return self.stock > 0


class ProductImage(Base):
    __tablename__ = "product_images"
    __table_args__ = (Index("ix_product_images_product_position", "product_id", "position"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(255))
    width: Mapped[int]
    height: Mapped[int]
    position: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    product: Mapped[Product] = relationship(back_populates="images")

    def url(self, size: str) -> str:
        return media_url(self.key, size) or ""


class ProductView(Base):
    """Una vista por visitante y día, para contar vistas sin inflarlas."""

    __tablename__ = "product_views"

    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), primary_key=True
    )
    viewer_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    view_date: Mapped[date] = mapped_column(Date, primary_key=True)
