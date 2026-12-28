"""Efectos de eliminar una cuenta sobre otros dominios (se amplía en cada fase)."""

from sqlalchemy.orm import Session

from app.models.user import User


def on_account_deleted(db: Session, user: User) -> None:
    """Se llama dentro de la transacción de anonimización."""
    return None
