from typing import Any

from sqlalchemy.orm import Session

from app.models.moderation import AuditLog
from app.models.user import User


def record(
    db: Session,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: int | None,
    ip: str | None = None,
    /,
    **meta: Any,
) -> None:
    """Registra una acción administrativa (sin commit: va en la misma transacción)."""
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            meta=meta,
            ip=ip,
        )
    )
