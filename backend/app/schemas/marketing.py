from datetime import datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, EmailStr, Field

from app.schemas.common import CleanText, Schema

# Ruta interna de la tienda ("/ofertas", "/categoria/neveras") o un enlace https.
LinkUrl = Annotated[str, Field(max_length=300, pattern=r"^(/|/[^/\s][^\s]*|https://[^\s]+)$")]


class BannerImage(Schema):
    md: str
    lg: str
    width: int
    height: int


class BannerOut(Schema):
    """Banner tal como lo ve el visitante."""

    id: int
    title: str
    subtitle: str | None
    cta_label: str | None
    link_url: str | None
    show_text: bool
    image: BannerImage


class AdminBanner(Schema):
    id: int
    title: str
    subtitle: str | None
    cta_label: str | None
    link_url: str | None
    show_text: bool
    image: BannerImage | None
    sort_order: int
    is_active: bool
    starts_at: datetime | None
    ends_at: datetime | None
    status: Literal["live", "scheduled", "expired", "inactive", "no_image"]
    """live: se está mostrando; scheduled: empieza después; expired: ya terminó."""
    created_at: datetime
    updated_at: datetime


class BannerIn(Schema):
    title: Annotated[CleanText, Field(min_length=3, max_length=80)]
    subtitle: Annotated[CleanText, Field(max_length=160)] | None = None
    cta_label: Annotated[CleanText, Field(max_length=30)] | None = None
    link_url: LinkUrl | None = None
    show_text: bool = True
    sort_order: Annotated[int, Field(ge=0, le=999)] = 0
    is_active: bool = False
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None


class NewsletterIn(Schema):
    email: EmailStr = Field(max_length=254)
    consent: Literal[True] = Field(
        description="Debe ser verdadero: la persona acepta recibir ofertas por correo."
    )
    source: Annotated[str, Field(max_length=30, pattern=r"^[a-z_]+$")] = "footer"


class NewsletterOut(Schema):
    message: str


class SubscriberOut(Schema):
    id: int
    email: str
    source: str
    created_at: datetime
    consent_at: datetime
