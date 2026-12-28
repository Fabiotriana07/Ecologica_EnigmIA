"""Hash de contraseñas (Argon2id), JWT de acceso y tokens aleatorios."""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from pwdlib import PasswordHash

from app.core.config import settings
from app.core.errors import TokenExpired, Unauthenticated

ALGORITHM = "HS256"
_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> tuple[bool, str | None]:
    """Devuelve (válida, nuevo_hash_si_hay_que_actualizarlo)."""
    try:
        return _password_hash.verify_and_update(password, password_hash)
    except Exception:
        return False, None


# Hash fijo para comparar cuando el usuario no existe (evita diferencias de tiempo).
_DUMMY_HASH = _password_hash.hash("contraseña-de-relleno-para-tiempos")


def burn_password_check(password: str) -> None:
    verify_password(password, _DUMMY_HASH)


def create_access_token(user_id: int, role: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.access_token_minutes)).timestamp()),
        "typ": "access",
    }
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    try:
        payload: dict[str, Any] = jwt.decode(
            token, settings.secret_key, algorithms=[ALGORITHM], options={"require": ["exp", "sub"]}
        )
    except jwt.ExpiredSignatureError as exc:
        raise TokenExpired() from exc
    except jwt.PyJWTError as exc:
        raise Unauthenticated("Tu sesión no es válida. Inicia sesión de nuevo.") from exc
    if payload.get("typ") != "access":
        raise Unauthenticated("Tu sesión no es válida. Inicia sesión de nuevo.")
    return payload


def decode_access_token_safe(token: str) -> dict[str, Any] | None:
    try:
        return decode_access_token(token)
    except (TokenExpired, Unauthenticated):
        return None


def new_opaque_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
