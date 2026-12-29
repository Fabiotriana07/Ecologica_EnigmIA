"""Solo con ENV=test: deja que las pruebas E2E lean los correos que la app habría enviado.

Nunca se monta en desarrollo ni en producción (ver `router.py`), y además se niega a responder
si el entorno no es de pruebas.
"""

from fastapi import APIRouter, Query

from app.core.config import settings
from app.core.errors import NotFound
from app.email.sender import OUTBOX

router = APIRouter(prefix="/testing", tags=["pruebas"], include_in_schema=False)


@router.get("/outbox")
def outbox(to: str = Query(max_length=254)) -> list[dict[str, str]]:
    if settings.env != "test":
        raise NotFound()
    wanted = to.strip().lower()
    return [
        {"to": e.to, "subject": e.subject, "text": e.text} for e in OUTBOX if e.to.lower() == wanted
    ]
