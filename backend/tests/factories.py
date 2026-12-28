"""Factories y helpers de pruebas (se amplían en cada fase)."""

import itertools
from collections.abc import Callable
from typing import Any

import pytest
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.core.security import create_access_token, hash_password
from app.models.user import User, UserRole, UserStatus

DEFAULT_PASSWORD = "Clave12345"
_counter = itertools.count(1)
# Un solo hash para todas las pruebas: Argon2 es lento a propósito.
_DEFAULT_HASH = hash_password(DEFAULT_PASSWORD)


def create_user(
    db: Session,
    *,
    email: str | None = None,
    password: str | None = None,
    full_name: str = "Ana Gómez",
    display_name: str | None = None,
    verified: bool = True,
    role: UserRole = UserRole.user,
    status: UserStatus = UserStatus.active,
    **extra: Any,
) -> User:
    n = next(_counter)
    user = User(
        email=email or f"usuario{n}@example.com",
        password_hash=hash_password(password) if password else _DEFAULT_HASH,
        full_name=full_name,
        display_name=display_name or full_name.split()[0],
        role=role,
        status=status,
        email_verified_at=utcnow() if verified else None,
        **extra,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def auth_headers(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user.id, user.role.value)}"}


@pytest.fixture
def make_user(db: Session) -> Callable[..., User]:
    def _make(**kwargs: Any) -> User:
        return create_user(db, **kwargs)

    return _make
