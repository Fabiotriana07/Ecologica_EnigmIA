"""Límites de peticiones con slowapi (memoria local; suficiente con un solo worker)."""

from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.core.config import settings
from app.core.errors import error_response


def ip_key(request: Request) -> str:
    return get_remote_address(request) or "unknown"


def user_key(request: Request) -> str:
    """Usa el id del usuario del access token si es válido; si no, la IP."""
    from app.core.security import decode_access_token_safe

    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        payload = decode_access_token_safe(auth[7:])
        if payload and payload.get("sub"):
            return f"user:{payload['sub']}"
    return f"ip:{ip_key(request)}"


limiter = Limiter(key_func=ip_key, enabled=settings.rate_limit_enabled, headers_enabled=False)


async def rate_limit_handler(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RateLimitExceeded)
    return error_response(
        request,
        429,
        "RATE_LIMITED",
        "Hiciste demasiadas solicitudes. Espera un momento e inténtalo de nuevo.",
        headers={"Retry-After": "60"},
    )
