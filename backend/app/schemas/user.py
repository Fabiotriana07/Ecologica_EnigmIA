from datetime import datetime
from typing import Annotated

from pydantic import Field

from app.models.user import UserRole
from app.schemas.common import CleanText, Phone, Schema


class UserMe(Schema):
    """Perfil privado del usuario autenticado."""

    id: int
    email: str
    full_name: str
    display_name: str
    phone: str | None
    avatar_url: str | None
    role: UserRole
    email_verified: bool
    created_at: datetime


class UserUpdate(Schema):
    full_name: Annotated[CleanText, Field(min_length=2, max_length=80)] | None = None
    display_name: Annotated[CleanText, Field(min_length=2, max_length=30)] | None = None
    phone: Phone = None
