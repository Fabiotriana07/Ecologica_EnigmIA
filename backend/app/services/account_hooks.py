"""Efectos de eliminar una cuenta sobre otros dominios."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.shop import Address, Order, OrderStatus
from app.models.user import User


def on_account_deleted(db: Session, user: User) -> None:
    """Dentro de la transacción de anonimización: cancela lo que no se pagó y borra direcciones."""
    from app.services.orders import cancel

    pending = db.scalars(
        select(Order).where(Order.user_id == user.id, Order.status == OrderStatus.pending_payment)
    )
    for order in pending:
        cancel(db, order, "La cuenta se eliminó antes de pagar.", actor=None, by_customer=True)
    db.execute(delete(Address).where(Address.user_id == user.id))
