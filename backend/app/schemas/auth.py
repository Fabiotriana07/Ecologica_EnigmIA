from typing import Annotated

from pydantic import EmailStr, Field

from app.schemas.common import CleanText, Password, Schema
from app.schemas.user import UserMe

Name = Annotated[CleanText, Field(min_length=2, max_length=80)]
DisplayName = Annotated[CleanText, Field(min_length=2, max_length=30)]


class RegisterIn(Schema):
    email: EmailStr = Field(max_length=254)
    password: Password
    full_name: Name
    display_name: DisplayName | None = None


class LoginIn(Schema):
    email: EmailStr = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)


class TokenOut(Schema):
    access_token: str
    token_type: str = "bearer"
    user: UserMe


class VerifyEmailIn(Schema):
    token: str = Field(min_length=10, max_length=200)


class ForgotPasswordIn(Schema):
    email: EmailStr = Field(max_length=254)


class ResetPasswordIn(Schema):
    token: str = Field(min_length=10, max_length=200)
    new_password: Password


class ChangePasswordIn(Schema):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class DeleteAccountIn(Schema):
    password: str = Field(min_length=1, max_length=128)
