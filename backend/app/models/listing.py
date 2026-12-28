from datetime import date, datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import JSON, Date, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, utcnow
from app.models.base import TimestampMixin, str_enum
from app.models.catalog import Category, City
from app.models.user import User
from app.storage.urls import media_url


class ListingStatus(StrEnum):
    draft = "draft"
    active = "active"
    paused = "paused"
    reserved = "reserved"
    sold = "sold"
    expired = "expired"
    hidden = "hidden"
    deleted = "deleted"


class Condition(StrEnum):
    like_new = "like_new"
    good = "good"
    fair = "fair"
    for_parts = "for_parts"


class FunctionalStatus(StrEnum):
    working = "working"
    partially_working = "partially_working"
    not_working = "not_working"


class DeliveryOption(StrEnum):
    pickup = "pickup"
    seller_delivers = "seller_delivers"
    shipping_agreed = "shipping_agreed"


class Listing(TimestampMixin, Base):
    __tablename__ = "listings"
    __table_args__ = (
        Index("ix_listings_status_published", "status", "published_at"),
        Index("ix_listings_status_category_published", "status", "category_id", "published_at"),
        Index("ix_listings_status_price", "status", "price"),
        Index("ix_listings_status_city", "status", "city_id"),
        Index("ix_listings_seller_status", "seller_id", "status"),
        Index(
            "ix_listings_active_expires",
            "expires_at",
            sqlite_where=text("status = 'active'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"))

    # En borrador los datos pueden estar incompletos; se exigen al publicar.
    title: Mapped[str | None] = mapped_column(String(80))
    slug: Mapped[str] = mapped_column(String(100), default="publicacion")
    description: Mapped[str | None] = mapped_column(Text)
    brand: Mapped[str | None] = mapped_column(String(40))
    model: Mapped[str | None] = mapped_column(String(60))
    year: Mapped[int | None]
    condition: Mapped[Condition | None] = mapped_column(str_enum(Condition))
    functional_status: Mapped[FunctionalStatus | None] = mapped_column(str_enum(FunctionalStatus))
    fault_description: Mapped[str | None] = mapped_column(String(500))

    price: Mapped[int | None]
    previous_price: Mapped[int | None]
    price_dropped_at: Mapped[datetime | None]
    is_negotiable: Mapped[bool] = mapped_column(default=False)

    attributes: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    city_id: Mapped[int | None] = mapped_column(ForeignKey("cities.id", ondelete="SET NULL"))
    neighborhood: Mapped[str | None] = mapped_column(String(60))
    delivery_options: Mapped[list[str]] = mapped_column(JSON, default=list)
    warranty_days: Mapped[int | None]

    status: Mapped[ListingStatus] = mapped_column(
        str_enum(ListingStatus), default=ListingStatus.draft
    )
    status_before_hidden: Mapped[ListingStatus | None] = mapped_column(
        str_enum(ListingStatus, name="status_before_hidden")
    )
    hidden_reason: Mapped[str | None] = mapped_column(String(300))
    reserved_for_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    views_count: Mapped[int] = mapped_column(default=0)
    favorites_count: Mapped[int] = mapped_column(default=0)

    published_at: Mapped[datetime | None]
    expires_at: Mapped[datetime | None]
    expiring_notified_at: Mapped[datetime | None]
    sold_at: Mapped[datetime | None]
    deleted_at: Mapped[datetime | None]

    seller: Mapped[User] = relationship(foreign_keys=[seller_id])
    category: Mapped[Category] = relationship(lazy="joined")
    city: Mapped[City | None] = relationship(lazy="joined")
    images: Mapped[list["ListingImage"]] = relationship(
        back_populates="listing",
        order_by="ListingImage.position",
        cascade="all, delete-orphan",
    )

    @property
    def cover(self) -> "ListingImage | None":
        return self.images[0] if self.images else None


class ListingImage(Base):
    __tablename__ = "listing_images"
    __table_args__ = (Index("ix_listing_images_listing_position", "listing_id", "position"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(ForeignKey("listings.id", ondelete="CASCADE"))
    key: Mapped[str] = mapped_column(String(255))
    width: Mapped[int]
    height: Mapped[int]
    position: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    listing: Mapped[Listing] = relationship(back_populates="images")

    def url(self, size: str) -> str:
        return media_url(self.key, size) or ""


class ListingView(Base):
    __tablename__ = "listing_views"

    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id", ondelete="CASCADE"), primary_key=True
    )
    viewer_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    view_date: Mapped[date] = mapped_column(Date, primary_key=True)
