import logging
from typing import Any

from fastapi import APIRouter, Body, Depends, Header, Request, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.schemas.shop import SimulatedPaymentIn, SimulatedPaymentOut
from app.services import payments as payment_service

router = APIRouter(prefix="/payments", tags=["pagos"])
logger = logging.getLogger("app.payments")


@router.post(
    "/wompi/events",
    summary="Eventos de Wompi (transaction.updated)",
    description="Wompi reintenta si no recibe 200. Se valida el checksum antes de aplicar nada.",
)
def wompi_events(
    event: dict[str, Any] = Body(...),
    db: Session = Depends(get_db),
    x_event_checksum: str | None = Header(None),
) -> Response:
    if not payment_service.handle_wompi_event(db, event, x_event_checksum):
        logger.warning("evento de Wompi con firma no válida")
        return Response(status_code=status.HTTP_401_UNAUTHORIZED)
    return Response(status_code=status.HTTP_200_OK)


@router.post(
    "/simulated/{reference}",
    response_model=SimulatedPaymentOut,
    summary="Completar un pago simulado (solo desarrollo y pruebas)",
)
@limiter.limit("30/minute")
def complete_simulated(
    request: Request,
    reference: str,
    data: SimulatedPaymentIn,
    db: Session = Depends(get_db),
) -> SimulatedPaymentOut:
    return payment_service.complete_simulated(db, reference, data.outcome)
