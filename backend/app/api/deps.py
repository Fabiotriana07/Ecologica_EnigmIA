from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import (
    AccountSuspended,
    EmailNotVerified,
    Forbidden,
    TokenExpired,
    Unauthenticated,
)
from app.core.security import decode_access_token
from app.models.user import User, UserStatus

bearer = HTTPBearer(auto_error=False, description="Access token JWT")


def _load_user(db: Session, token: str) -> User:
    payload = decode_access_token(token)
    try:
        user_id = int(payload["sub"])
    except (KeyError, ValueError) as exc:
        raise Unauthenticated() from exc
    user = db.get(User, user_id)
    if user is None or user.status == UserStatus.deleted:
        raise Unauthenticated()
    # Se valida en cada petición: una suspensión tiene efecto inmediato.
    if user.status == UserStatus.suspended:
        raise AccountSuspended()
    return user


def get_current_user(
    db: Session = Depends(get_db),
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> User:
    if creds is None or not creds.credentials:
        raise Unauthenticated()
    return _load_user(db, creds.credentials)


def get_optional_user(
    db: Session = Depends(get_db),
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> User | None:
    if creds is None or not creds.credentials:
        return None
    try:
        return _load_user(db, creds.credentials)
    except TokenExpired:
        # Se propaga para que el cliente refresque y reintente.
        raise
    except (Unauthenticated, AccountSuspended):
        return None


def require_verified(user: User = Depends(get_current_user)) -> User:
    if settings.require_email_verification and not user.email_verified:
        raise EmailNotVerified()
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise Forbidden()
    return user


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def check_origin(request: Request) -> None:
    """Defensa CSRF de los endpoints que usan la cookie de refresh."""
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in settings.allowed_origins:
        raise Forbidden("Origen no permitido.")
