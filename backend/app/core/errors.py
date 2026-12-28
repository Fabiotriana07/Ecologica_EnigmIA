"""Errores de dominio y handlers que devuelven siempre el mismo sobre JSON.

{"error": {"code": "...", "message": "...", "fields": {...}, "request_id": "..."}}
"""

import logging
from collections.abc import Mapping
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("app.errors")


class AppError(Exception):
    status_code = 400
    code = "BAD_REQUEST"
    message = "No pudimos procesar la solicitud."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        fields: dict[str, str] | None = None,
        status_code: int | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.message = message or self.message
        self.code = code or self.code
        self.fields = fields
        self.headers = headers
        if status_code is not None:
            self.status_code = status_code
        super().__init__(self.message)


class ValidationFailed(AppError):
    status_code = 422
    code = "VALIDATION_ERROR"
    message = "Revisa los campos marcados."


class Unauthenticated(AppError):
    status_code = 401
    code = "UNAUTHENTICATED"
    message = "Necesitas iniciar sesión."


class TokenExpired(AppError):
    status_code = 401
    code = "TOKEN_EXPIRED"
    message = "Tu sesión expiró."


class InvalidCredentials(AppError):
    status_code = 401
    code = "INVALID_CREDENTIALS"
    message = "Correo o contraseña incorrectos."


class Forbidden(AppError):
    status_code = 403
    code = "FORBIDDEN"
    message = "No tienes permiso para hacer esto."


class EmailNotVerified(AppError):
    status_code = 403
    code = "EMAIL_NOT_VERIFIED"
    message = "Verifica tu correo para continuar."


class AccountSuspended(AppError):
    status_code = 403
    code = "ACCOUNT_SUSPENDED"
    message = "Tu cuenta está suspendida. Si crees que es un error, contáctanos."


class NotFound(AppError):
    status_code = 404
    code = "NOT_FOUND"
    message = "No encontramos lo que buscas."


class Conflict(AppError):
    status_code = 409
    code = "CONFLICT"
    message = "La solicitud entra en conflicto con el estado actual."


class EmailTaken(Conflict):
    code = "EMAIL_TAKEN"
    message = "Ya existe una cuenta con ese correo."


class InvalidStateTransition(Conflict):
    code = "INVALID_STATE_TRANSITION"
    message = "Esta acción no está disponible en el estado actual."


class LimitExceeded(Conflict):
    code = "LIMIT_EXCEEDED"
    message = "Alcanzaste el límite permitido."


class FileTooLarge(AppError):
    status_code = 413
    code = "FILE_TOO_LARGE"
    message = "El archivo es demasiado grande."


class UploadInvalid(AppError):
    status_code = 422
    code = "UPLOAD_INVALID"
    message = "El archivo no es una imagen válida. Usa JPG, PNG o WebP."


class RateLimited(AppError):
    status_code = 429
    code = "RATE_LIMITED"
    message = "Hiciste demasiadas solicitudes. Espera un momento e inténtalo de nuevo."


def _request_id(request: Request) -> str | None:
    return getattr(request.state, "request_id", None)


def error_response(
    request: Request,
    status_code: int,
    code: str,
    message: str,
    fields: dict[str, str] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {"code": code, "message": message, "request_id": _request_id(request)}
    if fields:
        body["fields"] = fields
    return JSONResponse({"error": body}, status_code=status_code, headers=headers)


# --- Traducción de errores de Pydantic ------------------------------------------------------

_MESSAGES: dict[str, str] = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "Debe tener al menos {min_length} caracteres.",
    "string_too_long": "Debe tener máximo {max_length} caracteres.",
    "too_short": "Debe tener al menos {min_length} elementos.",
    "too_long": "Debe tener máximo {max_length} elementos.",
    "greater_than_equal": "Debe ser mayor o igual a {ge}.",
    "greater_than": "Debe ser mayor que {gt}.",
    "less_than_equal": "Debe ser menor o igual a {le}.",
    "less_than": "Debe ser menor que {lt}.",
    "int_parsing": "Debe ser un número entero.",
    "int_type": "Debe ser un número entero.",
    "int_from_float": "Debe ser un número entero.",
    "float_parsing": "Debe ser un número.",
    "float_type": "Debe ser un número.",
    "bool_parsing": "Debe ser verdadero o falso.",
    "bool_type": "Debe ser verdadero o falso.",
    "string_type": "Debe ser un texto.",
    "list_type": "Debe ser una lista.",
    "dict_type": "Formato no válido.",
    "enum": "Valor no válido.",
    "literal_error": "Valor no válido.",
    "json_invalid": "El cuerpo de la solicitud no es JSON válido.",
    "model_attributes_type": "Formato no válido.",
    "string_pattern_mismatch": "El formato no es válido.",
    "extra_forbidden": "Campo no permitido.",
    "date_parsing": "Fecha no válida.",
    "datetime_parsing": "Fecha no válida.",
}


def _format_number(value: Any) -> str:
    if isinstance(value, int | float) and float(value).is_integer() and abs(value) >= 1000:
        return f"{int(value):,}".replace(",", ".")
    return str(value)


def translate_validation_errors(errors: list[dict[str, Any]]) -> dict[str, str]:
    fields: dict[str, str] = {}
    for err in errors:
        loc = [str(p) for p in err.get("loc", ())]
        if loc and loc[0] in {"body", "query", "path", "header", "cookie", "form"}:
            loc = loc[1:]
        key = ".".join(loc) or "_"
        if key in fields:
            continue
        err_type = err.get("type", "")
        ctx = {k: _format_number(v) for k, v in (err.get("ctx") or {}).items()}
        msg = str(err.get("msg", ""))
        if err_type == "value_error":
            if "email" in msg.lower():
                text = "Ingresa un correo válido."
            else:
                text = msg.removeprefix("Value error, ")
        elif err_type in _MESSAGES:
            try:
                text = _MESSAGES[err_type].format(**ctx)
            except (KeyError, IndexError):
                text = _MESSAGES[err_type]
        else:
            text = "Valor no válido."
        fields[key] = text
    return fields


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(request: Request, exc: AppError) -> JSONResponse:
        return error_response(
            request, exc.status_code, exc.code, exc.message, exc.fields, exc.headers
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        fields = translate_validation_errors(list(exc.errors()))
        return error_response(
            request, 422, "VALIDATION_ERROR", "Revisa los campos marcados.", fields
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if exc.status_code == 404:
            return error_response(request, 404, "NOT_FOUND", "No encontramos lo que buscas.")
        if exc.status_code == 405:
            return error_response(request, 405, "METHOD_NOT_ALLOWED", "Método no permitido.")
        return error_response(
            request, exc.status_code, "HTTP_ERROR", str(exc.detail), headers=exc.headers
        )

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Error no controlado", extra={"request_id": _request_id(request)})
        return error_response(
            request,
            500,
            "INTERNAL_ERROR",
            "Algo salió mal de nuestro lado. Inténtalo de nuevo en un momento.",
        )
