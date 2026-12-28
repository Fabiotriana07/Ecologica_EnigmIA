from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, utcnow
from app.models.base import str_enum
from app.models.listing import Listing
from app.models.user import User


class RevieweeRole(StrEnum):
    seller = "seller"
    buyer = "buyer"


class Sale(Base):
    __tablename__ = "sales"
    __table_args__ = (
        Index("ix_sales_seller", "seller_id", "created_at"),
        Index("ix_sales_buyer", "buyer_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id", ondelete="CASCADE"), unique=True
    )
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # null = vendido fuera de la plataforma
    buyer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    final_price: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    listing: Mapped[Listing] = relationship(lazy="joined")
    seller: Mapped[User] = relationship(foreign_keys=[seller_id], lazy="joined")
    buyer: Mapped[User | None] = relationship(foreign_keys=[buyer_id], lazy="joined")
    reviews: Mapped[list["Review"]] = relationship(back_populates="sale")


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("sale_id", "reviewer_id", name="uq_reviews_sale_reviewer"),
        CheckConstraint("rating BETWEEN 1 AND 5", name="rating_range"),
        Index("ix_reviews_reviewee", "reviewee_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sales.id", ondelete="CASCADE"))
    reviewer_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reviewee_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reviewee_role: Mapped[RevieweeRole] = mapped_column(str_enum(RevieweeRole))
    rating: Mapped[int]
    comment: Mapped[str | None] = mapped_column(String(500))
    is_hidden: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)

    sale: Mapped[Sale] = relationship(back_populates="reviews")
    reviewer: Mapped[User] = relationship(foreign_keys=[reviewer_id], lazy="joined")
