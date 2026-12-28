from datetime import datetime
from typing import Annotated, Literal

from pydantic import Field

from app.schemas.chat import PartyOut
from app.schemas.common import CleanText, Schema
from app.schemas.listing import CoverOut


class MarkSoldIn(Schema):
    buyer_id: int | None = None
    final_price: Annotated[int, Field(ge=1000, le=100_000_000)]


class ReviewIn(Schema):
    rating: Annotated[int, Field(ge=1, le=5)]
    comment: Annotated[CleanText, Field(max_length=500)] | None = None


class MyReviewOut(Schema):
    id: int
    rating: int
    comment: str | None
    created_at: datetime


class SaleListing(Schema):
    id: int
    slug: str
    title: str | None
    cover: CoverOut | None


class SaleOut(Schema):
    id: int
    role: Literal["seller", "buyer"]
    listing: SaleListing
    other_party: PartyOut | None
    final_price: int
    created_at: datetime
    review_status: Literal["pending", "done", "expired", "unavailable"]
    review_deadline: datetime | None
    my_review: MyReviewOut | None
    their_review: MyReviewOut | None


class SalePage(Schema):
    items: list[SaleOut]
    total: int
    page: int
    page_size: int
    pages: int
