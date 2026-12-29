"""Pagos con Wompi (Web Checkout) y un proveedor simulado para desarrollo (ESPECIFICACION.md V2.4).

Referencias de Wompi (docs.wompi.co, Colombia):
- Firma de integridad: SHA256(referencia + monto_en_centavos + moneda [+ expiración] + secreto).
- Consulta: GET {api}/transactions/{id} con la llave privada (Bearer).
- Eventos: SHA256(valores de signature.properties en orden + timestamp + secreto de eventos),
  comparado con el encabezado X-Event-Checksum o signature.checksum.
"""

import hashlib
import hmac
import logging
import secrets
from datetime import UTC
from typing import Any
from urllib.parse import urlencode

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppError, Conflict, NotFound, ValidationFailed
from app.models.shop import Order, Payment, PaymentProvider, PaymentStatus
from app.models.user import User
from app.schemas.shop import CheckoutAction, SimulatedPaymentOut
from app.services import orders

logger = logging.getLogger("app.payments")

WOMPI_CHECKOUT_URL = "https://checkout.wompi.co/p/"
CURRENCY = "COP"
WOMPI_STATUS = {
    "APPROVED": PaymentStatus.approved,
    "DECLINED": PaymentStatus.declined,
    "VOIDED": PaymentStatus.voided,
    "ERROR": PaymentStatus.error,
    "PENDING": PaymentStatus.pending,
}
FAILED = {PaymentStatus.declined, PaymentStatus.error, PaymentStatus.voided}


class PaymentGatewayError(AppError):
    status_code = 502
    code = "PAYMENT_GATEWAY_ERROR"
    message = "No pudimos consultar la pasarela de pagos. Inténtalo de nuevo en un momento."


# --- Wompi: firmas -----------------------------------------------------------------------------


def integrity_signature(
    reference: str, amount_in_cents: int, currency: str, secret: str, expiration: str = ""
) -> str:
    raw = f"{reference}{amount_in_cents}{currency}{expiration}{secret}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _get_path(data: dict[str, Any], path: str) -> Any:
    value: Any = data
    for part in path.split("."):
        if not isinstance(value, dict) or part not in value:
            return ""
        value = value[part]
    return value


def event_checksum(event: dict[str, Any], secret: str) -> str:
    properties = event.get("signature", {}).get("properties", [])
    data = event.get("data", {})
    values = "".join(str(_get_path(data, p)) for p in properties)
    raw = f"{values}{event.get('timestamp', '')}{secret}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def valid_event(event: dict[str, Any], header_checksum: str | None) -> bool:
    received = header_checksum or event.get("signature", {}).get("checksum") or ""
    expected = event_checksum(event, settings.wompi_events_secret)
    return bool(received) and hmac.compare_digest(expected.lower(), received.lower())


# --- Checkout ----------------------------------------------------------------------------------


def _return_url(order: Order) -> str:
    return f"{settings.frontend_origin.rstrip('/')}/pedidos/{order.code}/pago"


def _wompi_phone(phone: str) -> tuple[str, str]:
    digits = "".join(c for c in phone if c.isdigit())
    if digits.startswith("57") and len(digits) == 12:
        return "+57", digits[2:]
    return "+57", digits[-10:]


def checkout_action(order: Order, payment: Payment) -> CheckoutAction:
    if payment.provider == PaymentProvider.simulated:
        return CheckoutAction(
            provider="simulated",
            url=f"{settings.frontend_origin.rstrip('/')}/pago-simulado",
            params={
                "reference": payment.reference,
                "amount": str(payment.amount),
                "order": order.code,
            },
        )
    cents = payment.amount * 100
    params = {
        "public-key": settings.wompi_public_key,
        "currency": CURRENCY,
        "amount-in-cents": str(cents),
        "reference": payment.reference,
        "redirect-url": _return_url(order),
        "customer-data:email": order.user.email,
        "customer-data:full-name": order.user.full_name,
    }
    prefix, number = _wompi_phone(order.phone)
    if number:
        params["customer-data:phone-number"] = number
        params["customer-data:phone-number-prefix"] = prefix
    expiration = ""
    if order.payment_expires_at is not None:
        # Wompi deja de aceptar el pago al vencer el pedido (mismo valor en la firma).
        expires = order.payment_expires_at.astimezone(UTC)
        expiration = expires.strftime("%Y-%m-%dT%H:%M:%S.") + f"{expires.microsecond // 1000:03d}Z"
        params["expiration-time"] = expiration
    params["signature:integrity"] = integrity_signature(
        payment.reference, cents, CURRENCY, settings.wompi_integrity_secret, expiration
    )
    return CheckoutAction(provider="wompi", url=WOMPI_CHECKOUT_URL, params=params)


def checkout_url(action: CheckoutAction) -> str:
    return f"{action.url}?{urlencode(action.params)}"


def retry_payment(db: Session, user: User, code: str) -> tuple[Order, CheckoutAction]:
    order = orders.get_customer_order(db, user, code)
    if not orders.can_pay(order):
        raise Conflict("Este pedido ya no se puede pagar.")
    payment = orders.new_payment(order)
    db.commit()
    db.refresh(order)
    return order, checkout_action(order, payment)


def current_checkout(order: Order) -> CheckoutAction:
    pending = [p for p in order.payments if p.status == PaymentStatus.pending]
    if not pending:
        raise Conflict("Este pedido no tiene un pago pendiente.")
    return checkout_action(order, pending[-1])


# --- Aplicar resultados ------------------------------------------------------------------------


def apply_result(
    db: Session,
    payment: Payment,
    *,
    status: PaymentStatus,
    transaction_id: str | None,
    method: str | None,
    raw: dict[str, Any] | None = None,
) -> None:
    """Aplica un resultado de la pasarela de forma idempotente (repetirlo no cambia nada)."""
    previous = payment.status
    if previous == status and payment.provider_transaction_id == transaction_id:
        return
    if previous == PaymentStatus.approved and status != PaymentStatus.voided:
        return  # un aprobado solo puede pasar a anulado
    if status == PaymentStatus.pending and previous != PaymentStatus.pending:
        return
    payment.status = status
    payment.provider_transaction_id = transaction_id or payment.provider_transaction_id
    payment.payment_method = method or payment.payment_method
    if raw is not None:
        payment.raw = raw
    mails: list[orders.Mail] = []
    if status == PaymentStatus.approved:
        mails = orders.on_payment_approved(db, payment)
    elif status in FAILED and previous != PaymentStatus.approved:
        orders.on_payment_failed(db, payment)
    elif status == PaymentStatus.voided and previous == PaymentStatus.approved:
        order = payment.order
        order.needs_review = True
        orders.add_event(
            db,
            order,
            "payment_voided",
            f"La pasarela anuló el pago {payment.reference}. Revisar el pedido.",
            visible=False,
        )
    db.commit()
    for send in mails:
        send()


def _payment_by_reference(db: Session, reference: str) -> Payment | None:
    return db.scalar(select(Payment).where(Payment.reference == reference))


def _apply_wompi_transaction(db: Session, tx: dict[str, Any]) -> Payment | None:
    payment = _payment_by_reference(db, str(tx.get("reference", "")))
    if payment is None:
        logger.warning("Wompi: referencia desconocida", extra={"tx": tx.get("id")})
        return None
    if int(tx.get("amount_in_cents", -1)) != payment.amount * 100 or tx.get("currency") != CURRENCY:
        logger.error("monto o moneda no coinciden", extra={"reference": payment.reference})
        orders.add_event(
            db,
            payment.order,
            "payment_mismatch",
            f"La transacción {tx.get('id')} no coincide en monto o moneda. No se aplicó.",
            visible=False,
        )
        payment.order.needs_review = True
        db.commit()
        return payment
    status = WOMPI_STATUS.get(str(tx.get("status")), PaymentStatus.pending)
    apply_result(
        db,
        payment,
        status=status,
        transaction_id=str(tx.get("id")),
        method=tx.get("payment_method_type"),
        raw={k: tx.get(k) for k in ("id", "status", "payment_method_type", "created_at")},
    )
    return payment


def fetch_wompi_transaction(transaction_id: str) -> dict[str, Any]:
    url = f"{settings.wompi_api_url}/transactions/{transaction_id}"
    try:
        response = httpx.get(
            url, headers={"Authorization": f"Bearer {settings.wompi_private_key}"}, timeout=10
        )
    except httpx.HTTPError as exc:
        raise PaymentGatewayError() from exc
    if response.status_code == 404:
        raise NotFound("La pasarela no encontró esa transacción.")
    if response.status_code >= 400:
        raise PaymentGatewayError()
    data = response.json().get("data")
    if not isinstance(data, dict):
        raise PaymentGatewayError()
    return data


def sync_payment(db: Session, user: User, code: str, transaction_id: str) -> Order:
    """Al volver de la pasarela: consulta la transacción y la aplica (el evento es la fuente)."""
    order = orders.get_customer_order(db, user, code)
    references = {p.reference for p in order.payments}
    if settings.payment_provider == "simulated":
        payment = db.scalar(
            select(Payment).where(
                Payment.order_id == order.id, Payment.provider_transaction_id == transaction_id
            )
        )
        if payment is None:
            raise NotFound("No encontramos ese pago.")
    else:
        tx = fetch_wompi_transaction(transaction_id)
        if tx.get("reference") not in references:
            raise ValidationFailed("Esa transacción no corresponde a este pedido.")
        _apply_wompi_transaction(db, tx)
    db.refresh(order)
    return order


def handle_wompi_event(db: Session, event: dict[str, Any], header_checksum: str | None) -> bool:
    """Procesa un evento de Wompi. Devuelve False si la firma no es válida."""
    if not settings.wompi_events_secret or not valid_event(event, header_checksum):
        return False
    if event.get("event") != "transaction.updated":
        return True
    tx = event.get("data", {}).get("transaction")
    if isinstance(tx, dict):
        _apply_wompi_transaction(db, tx)
    return True


def complete_simulated(db: Session, reference: str, outcome: str) -> SimulatedPaymentOut:
    if settings.payment_provider != "simulated" or settings.is_production:
        raise NotFound()
    payment = _payment_by_reference(db, reference)
    if payment is None or payment.provider != PaymentProvider.simulated:
        raise NotFound("No encontramos ese pago.")
    if payment.status != PaymentStatus.pending:
        raise Conflict("Este pago ya se procesó.")
    if not orders.can_pay(payment.order):
        raise Conflict("Este pedido ya no se puede pagar.")
    transaction_id = f"SIM-{secrets.token_hex(6).upper()}"
    apply_result(
        db,
        payment,
        status=PaymentStatus.approved if outcome == "approved" else PaymentStatus.declined,
        transaction_id=transaction_id,
        method="SIMULADO",
        raw={"simulated": True, "outcome": outcome},
    )
    return SimulatedPaymentOut(
        transaction_id=transaction_id,
        redirect_url=f"{_return_url(payment.order)}?id={transaction_id}",
    )
