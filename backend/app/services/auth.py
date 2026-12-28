"""Registro, sesiones con refresh rotativo, verificación de correo y contraseñas."""

import uuid
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import (
    AccountSuspended,
    EmailTaken,
    InvalidCredentials,
    NotFound,
    Unauthenticated,
    ValidationFailed,
)
from app.core.security import (
    burn_password_check,
    create_access_token,
    hash_password,
    hash_token,
    new_opaque_token,
    verify_password,
)
from app.email.sender import send_email
from app.email.templates import reset_password_email, verification_email
from app.models.user import RefreshToken, TokenPurpose, User, UserStatus, UserToken
from app.schemas.auth import RegisterIn

VERIFY_TTL = timedelta(hours=24)
RESET_TTL = timedelta(hours=1)


@dataclass
class IssuedSession:
    user: User
    access_token: str
    refresh_token: str


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


# --- Registro y login -----------------------------------------------------------------------


def register(
    db: Session, data: RegisterIn, user_agent: str | None, ip: str | None
) -> IssuedSession:
    email = normalize_email(str(data.email))
    if data.password.lower() == email:
        raise ValidationFailed(fields={"password": "La contraseña no puede ser igual a tu correo."})
    if get_user_by_email(db, email):
        raise EmailTaken(fields={"email": "Ya existe una cuenta con ese correo."})
    display = data.display_name or data.full_name.split()[0]
    user = User(
        email=email,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        display_name=display[:30],
        last_login_at=utcnow(),
    )
    db.add(user)
    db.flush()
    token = _create_user_token(db, user, TokenPurpose.verify_email, VERIFY_TTL)
    session = issue_session(db, user, user_agent, ip)
    db.commit()
    send_email(verification_email(user.email, user.display_name, token))
    return session


def authenticate(
    db: Session, email: str, password: str, user_agent: str | None, ip: str | None
) -> IssuedSession:
    user = get_user_by_email(db, email)
    if user is None or user.status == UserStatus.deleted:
        burn_password_check(password)
        raise InvalidCredentials()
    ok, new_hash = verify_password(password, user.password_hash)
    if not ok:
        raise InvalidCredentials()
    if user.status == UserStatus.suspended:
        raise AccountSuspended()
    if new_hash:
        user.password_hash = new_hash
    user.last_login_at = utcnow()
    session = issue_session(db, user, user_agent, ip)
    db.commit()
    return session


# --- Refresh tokens -------------------------------------------------------------------------


def issue_session(
    db: Session,
    user: User,
    user_agent: str | None,
    ip: str | None,
    family_id: str | None = None,
) -> IssuedSession:
    raw = new_opaque_token()
    token = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw),
        family_id=family_id or str(uuid.uuid4()),
        expires_at=utcnow() + timedelta(days=settings.refresh_token_days),
        user_agent=(user_agent or "")[:255] or None,
        ip=(ip or "")[:64] or None,
    )
    db.add(token)
    db.flush()
    return IssuedSession(
        user=user,
        access_token=create_access_token(user.id, user.role.value),
        refresh_token=raw,
    )


def rotate_refresh_token(
    db: Session, raw: str | None, user_agent: str | None, ip: str | None
) -> IssuedSession:
    if not raw:
        raise Unauthenticated()
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)))
    if token is None:
        raise Unauthenticated()
    now = utcnow()
    if token.revoked_at is not None:
        # Reúso de un token ya rotado: posible robo. Se revoca toda la familia.
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == token.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        raise Unauthenticated("Tu sesión se cerró por seguridad. Inicia sesión de nuevo.")
    if token.expires_at <= now:
        raise Unauthenticated()
    user = db.get(User, token.user_id)
    if user is None or user.status == UserStatus.deleted:
        raise Unauthenticated()
    if user.status == UserStatus.suspended:
        raise AccountSuspended()
    session = issue_session(db, user, user_agent, ip, family_id=token.family_id)
    new_token = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(session.refresh_token))
    )
    token.revoked_at = now
    token.replaced_by_id = new_token.id if new_token else None
    db.commit()
    return session


def revoke_refresh_token(db: Session, raw: str | None) -> None:
    if not raw:
        return
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)))
    if token and token.revoked_at is None:
        token.revoked_at = utcnow()
        db.commit()


def revoke_all_sessions(db: Session, user_id: int, *, commit: bool = True) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=utcnow())
    )
    if commit:
        db.commit()


# --- Tokens de correo -----------------------------------------------------------------------


def _create_user_token(db: Session, user: User, purpose: TokenPurpose, ttl: timedelta) -> str:
    now = utcnow()
    # Emitir uno nuevo invalida los anteriores del mismo propósito.
    db.execute(
        update(UserToken)
        .where(
            UserToken.user_id == user.id,
            UserToken.purpose == purpose,
            UserToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    raw = new_opaque_token()
    db.add(
        UserToken(
            user_id=user.id, purpose=purpose, token_hash=hash_token(raw), expires_at=now + ttl
        )
    )
    db.flush()
    return raw


def _consume_user_token(db: Session, raw: str, purpose: TokenPurpose) -> User:
    token = db.scalar(
        select(UserToken).where(
            UserToken.token_hash == hash_token(raw), UserToken.purpose == purpose
        )
    )
    now = utcnow()
    if token is None or token.used_at is not None or token.expires_at <= now:
        raise NotFound(
            "El enlace no es válido o ya venció. Solicita uno nuevo.", code="TOKEN_INVALID"
        )
    user = db.get(User, token.user_id)
    if user is None or user.status == UserStatus.deleted:
        raise NotFound(
            "El enlace no es válido o ya venció. Solicita uno nuevo.", code="TOKEN_INVALID"
        )
    token.used_at = now
    return user


def verify_email(db: Session, raw: str) -> User:
    user = _consume_user_token(db, raw, TokenPurpose.verify_email)
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
    db.commit()
    return user


def resend_verification(db: Session, user: User) -> None:
    if user.email_verified_at is not None:
        return
    token = _create_user_token(db, user, TokenPurpose.verify_email, VERIFY_TTL)
    db.commit()
    send_email(verification_email(user.email, user.display_name, token))


def forgot_password(db: Session, email: str) -> None:
    user = get_user_by_email(db, email)
    if user is None or user.status != UserStatus.active:
        return
    token = _create_user_token(db, user, TokenPurpose.reset_password, RESET_TTL)
    db.commit()
    send_email(reset_password_email(user.email, user.display_name, token))


def reset_password(db: Session, raw: str, new_password: str) -> None:
    user = _consume_user_token(db, raw, TokenPurpose.reset_password)
    if new_password.lower() == user.email:
        raise ValidationFailed(
            fields={"new_password": "La contraseña no puede ser igual a tu correo."}
        )
    user.password_hash = hash_password(new_password)
    # Quien recibió el enlace demostró acceso al correo.
    if user.email_verified_at is None:
        user.email_verified_at = utcnow()
    revoke_all_sessions(db, user.id, commit=False)
    db.commit()


def change_password(db: Session, user: User, current: str, new: str) -> None:
    ok, _ = verify_password(current, user.password_hash)
    if not ok:
        raise ValidationFailed(fields={"current_password": "La contraseña actual no es correcta."})
    if new.lower() == user.email:
        raise ValidationFailed(
            fields={"new_password": "La contraseña no puede ser igual a tu correo."}
        )
    if current == new:
        raise ValidationFailed(fields={"new_password": "Usa una contraseña distinta a la actual."})
    user.password_hash = hash_password(new)
    revoke_all_sessions(db, user.id, commit=False)
    db.commit()
