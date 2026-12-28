from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import check_origin, client_ip, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError, error_response
from app.core.rate_limit import limiter
from app.models.user import User
from app.schemas.auth import (
    ForgotPasswordIn,
    LoginIn,
    RegisterIn,
    ResetPasswordIn,
    TokenOut,
    VerifyEmailIn,
)
from app.schemas.user import UserMe
from app.services import auth as auth_service
from app.services.auth import IssuedSession

router = APIRouter(prefix="/auth", tags=["autenticación"])

REFRESH_COOKIE = "refresh_token"
COOKIE_PATH = "/api/v1/auth"
# Indicador no sensible (legible por JS) para que el frontend sepa si vale la pena
# intentar restaurar la sesión al cargar, sin generar un 401 en cada visita anónima.
SESSION_HINT_COOKIE = "eco_session"


def set_refresh_cookie(response: Response, raw: str) -> None:
    max_age = settings.refresh_token_days * 86400
    response.set_cookie(
        REFRESH_COOKIE,
        raw,
        max_age=max_age,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        path=COOKIE_PATH,
    )
    response.set_cookie(
        SESSION_HINT_COOKIE,
        "1",
        max_age=max_age,
        httponly=False,
        secure=settings.is_production,
        samesite="lax",
        path="/",
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        REFRESH_COOKIE,
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
    )
    response.delete_cookie(
        SESSION_HINT_COOKIE, path="/", secure=settings.is_production, samesite="lax"
    )


def session_response(response: Response, session: IssuedSession) -> TokenOut:
    set_refresh_cookie(response, session.refresh_token)
    response.headers["Cache-Control"] = "no-store"
    return TokenOut(access_token=session.access_token, user=UserMe.model_validate(session.user))


@router.post(
    "/register",
    response_model=TokenOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear una cuenta (inicia sesión de una vez)",
)
@limiter.limit("3/minute;20/day")
def register(
    request: Request, response: Response, data: RegisterIn, db: Session = Depends(get_db)
) -> TokenOut:
    session = auth_service.register(db, data, request.headers.get("user-agent"), client_ip(request))
    return session_response(response, session)


@router.post("/login", response_model=TokenOut, summary="Iniciar sesión")
@limiter.limit("5/minute")
def login(
    request: Request, response: Response, data: LoginIn, db: Session = Depends(get_db)
) -> TokenOut:
    session = auth_service.authenticate(
        db, str(data.email), data.password, request.headers.get("user-agent"), client_ip(request)
    )
    return session_response(response, session)


@router.post(
    "/refresh",
    response_model=TokenOut,
    summary="Renovar la sesión con la cookie de refresh (la rota)",
    responses={401: {"description": "Sin sesión válida"}},
)
def refresh(
    request: Request, response: Response, db: Session = Depends(get_db)
) -> TokenOut | JSONResponse:
    check_origin(request)
    try:
        session = auth_service.rotate_refresh_token(
            db,
            request.cookies.get(REFRESH_COOKIE),
            request.headers.get("user-agent"),
            client_ip(request),
        )
    except AppError as exc:
        # Sin sesión válida: se responde 401 y se borra la cookie.
        res = error_response(request, exc.status_code, exc.code, exc.message)
        clear_refresh_cookie(res)
        return res
    return session_response(response, session)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, summary="Cerrar esta sesión")
def logout(request: Request, db: Session = Depends(get_db)) -> Response:
    check_origin(request)
    auth_service.revoke_refresh_token(db, request.cookies.get(REFRESH_COOKIE))
    res = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_refresh_cookie(res)
    return res


@router.post(
    "/logout-all",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Cerrar sesión en todos los dispositivos",
)
def logout_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    auth_service.revoke_all_sessions(db, user.id)
    res = Response(status_code=status.HTTP_204_NO_CONTENT)
    clear_refresh_cookie(res)
    return res


@router.post("/verify-email", status_code=status.HTTP_204_NO_CONTENT, summary="Confirmar el correo")
def verify_email(data: VerifyEmailIn, db: Session = Depends(get_db)) -> Response:
    auth_service.verify_email(db, data.token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/resend-verification",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Reenviar el correo de verificación",
)
@limiter.limit("3/hour")
def resend_verification(
    request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    auth_service.resend_verification(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/forgot-password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Pedir enlace para restablecer la contraseña (siempre responde 204)",
)
@limiter.limit("3/hour")
def forgot_password(
    request: Request, data: ForgotPasswordIn, db: Session = Depends(get_db)
) -> Response:
    auth_service.forgot_password(db, str(data.email))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/reset-password",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Restablecer la contraseña con el enlace del correo",
)
@limiter.limit("10/hour")
def reset_password(
    request: Request, data: ResetPasswordIn, db: Session = Depends(get_db)
) -> Response:
    auth_service.reset_password(db, data.token, data.new_password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
