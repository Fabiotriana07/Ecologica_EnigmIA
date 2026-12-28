from typing import BinaryIO

from sqlalchemy.orm import Session

from app.core.errors import ValidationFailed
from app.core.security import verify_password
from app.models.user import User, UserStatus
from app.schemas.user import UserUpdate
from app.services import images as image_service
from app.services.auth import revoke_all_sessions
from app.services.catalog import require_city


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
    if changes.get("city_id") is not None:
        require_city(db, changes["city_id"])
    for field in ("full_name", "display_name", "show_whatsapp"):
        if field in changes and changes[field] is None:
            changes.pop(field)
    if "bio" in changes and not changes["bio"]:
        changes["bio"] = None
    for field, value in changes.items():
        setattr(user, field, value)
    if user.show_whatsapp and not user.phone:
        raise ValidationFailed(
            fields={"phone": "Agrega tu celular para mostrar el botón de WhatsApp."}
        )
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
    """Borra los datos personales y conserva ventas y reseñas por integridad."""
    from app.services import account_hooks

    user.email = f"deleted-{user.id}@invalid"
    user.full_name = "Usuario eliminado"
    user.display_name = "Usuario eliminado"
    user.phone = None
    user.show_whatsapp = False
    user.bio = None
    image_service.delete_image(user.avatar_key)
    user.avatar_key = None
    user.city_id = None
    user.status = UserStatus.deleted
    revoke_all_sessions(db, user.id, commit=False)
    account_hooks.on_account_deleted(db, user)
