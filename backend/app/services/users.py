from typing import BinaryIO

from sqlalchemy.orm import Session

from app.core.errors import ValidationFailed
from app.core.security import verify_password
from app.models.user import User, UserStatus
from app.schemas.user import UserUpdate
from app.services import images as image_service
from app.services.auth import revoke_all_sessions


def set_avatar(db: Session, user: User, stream: BinaryIO) -> User:
    data = image_service.read_limited(stream)
    new_key = image_service.store_avatar(user.id, data)
    old_key = user.avatar_key
    user.avatar_key = new_key
    db.commit()
    image_service.delete_image(old_key)
    db.refresh(user)
    return user


def remove_avatar(db: Session, user: User) -> User:
    old_key = user.avatar_key
    user.avatar_key = None
    db.commit()
    image_service.delete_image(old_key)
    db.refresh(user)
    return user


def update_me(db: Session, user: User, data: UserUpdate) -> User:
    changes = data.model_dump(exclude_unset=True)
    for field in ("full_name", "display_name"):
        if field in changes and changes[field] is None:
            changes.pop(field)
    for field, value in changes.items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return user


def delete_account(db: Session, user: User, password: str) -> None:
    ok, _ = verify_password(password, user.password_hash)
    if not ok:
        raise ValidationFailed(fields={"password": "La contraseña no es correcta."})
    anonymize_user(db, user)
    db.commit()


def anonymize_user(db: Session, user: User) -> None:
    """Borra los datos personales; los pedidos y reseñas quedan por integridad contable."""
    from app.services import account_hooks

    user.email = f"deleted-{user.id}@invalid"
    user.full_name = "Usuario eliminado"
    user.display_name = "Usuario eliminado"
    user.phone = None
    image_service.delete_image(user.avatar_key)
    user.avatar_key = None
    user.status = UserStatus.deleted
    revoke_all_sessions(db, user.id, commit=False)
    account_hooks.on_account_deleted(db, user)
