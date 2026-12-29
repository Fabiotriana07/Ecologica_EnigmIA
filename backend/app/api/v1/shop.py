from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.user import User
from app.schemas.shop import (
    AddressIn,
    AddressOut,
    CheckoutAction,
    MyReviewOut,
    OrderCreate,
    OrderCreated,
    OrderDetail,
    OrderPage,
    PaymentSyncIn,
    QuoteIn,
    QuoteOut,
    ReviewIn,
    ShippingCityOut,
    TrackIn,
    TrackOut,
)
from app.services import orders as order_service
from app.services import payments as payment_service
from app.services import reviews as review_service
from app.services import shipping as shipping_service

router = APIRouter(tags=["compra"])


# --- Envíos y carrito -------------------------------------------------------------------------


@router.get("/shipping/cities", response_model=list[ShippingCityOut], summary="Ciudades con envío")
def shipping_cities(response: Response, db: Session = Depends(get_db)) -> list[ShippingCityOut]:
    response.headers["Cache-Control"] = "public, max-age=300"
    return shipping_service.shipping_cities(db)


@router.post("/checkout/quote", response_model=QuoteOut, summary="Cotizar el carrito")
@limiter.limit("60/minute")
def checkout_quote(request: Request, data: QuoteIn, db: Session = Depends(get_db)) -> QuoteOut:
    return order_service.quote(db, data.items, data.city_id)


# --- Direcciones ------------------------------------------------------------------------------


@router.get("/me/addresses", response_model=list[AddressOut], summary="Mis direcciones")
def my_addresses(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[AddressOut]:
    return [shipping_service.address_out(db, a) for a in shipping_service.list_addresses(db, user)]


@router.post(
    "/me/addresses",
    response_model=AddressOut,
    status_code=status.HTTP_201_CREATED,
    summary="Agregar una dirección",
)
def create_address(
    data: AddressIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> AddressOut:
    return shipping_service.address_out(db, shipping_service.create_address(db, user, data))


@router.put("/me/addresses/{address_id}", response_model=AddressOut, summary="Editar dirección")
def update_address(
    address_id: int,
    data: AddressIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AddressOut:
    address = shipping_service.update_address(db, user, address_id, data)
    return shipping_service.address_out(db, address)


@router.delete(
    "/me/addresses/{address_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Borrar dirección",
)
def delete_address(
    address_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    shipping_service.delete_address(db, user, address_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- Pedidos ----------------------------------------------------------------------------------


@router.post(
    "/orders",
    response_model=OrderCreated,
    status_code=status.HTTP_201_CREATED,
    summary="Crear el pedido y obtener el enlace de pago",
)
@limiter.limit("10/minute", key_func=user_key)
def create_order(
    request: Request,
    data: OrderCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderCreated:
    order, payment = order_service.create_order(db, user, data)
    return OrderCreated(
        order=order_service.detail(db, order),
        checkout=payment_service.checkout_action(order, payment),
    )


@router.get("/orders", response_model=OrderPage, summary="Mis pedidos")
def my_orders(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=50),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderPage:
    return order_service.my_orders(db, user, page, page_size)


@router.get("/orders/{code}", response_model=OrderDetail, summary="Detalle y rastreo")
def order_detail(
    code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OrderDetail:
    return order_service.detail(db, order_service.get_customer_order(db, user, code))


@router.post(
    "/orders/{code}/pay",
    response_model=CheckoutAction,
    summary="Pagar (o reintentar el pago de) un pedido pendiente",
)
@limiter.limit("10/minute", key_func=user_key)
def pay_order(
    request: Request,
    code: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CheckoutAction:
    _, action = payment_service.retry_payment(db, user, code)
    return action


@router.post(
    "/orders/{code}/payments/sync",
    response_model=OrderDetail,
    summary="Consultar el resultado del pago al volver de la pasarela",
)
@limiter.limit("30/minute", key_func=user_key)
def sync_payment(
    request: Request,
    code: str,
    data: PaymentSyncIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderDetail:
    order = payment_service.sync_payment(db, user, code, data.transaction_id)
    return order_service.detail(db, order)


@router.post(
    "/orders/{code}/cancel", response_model=OrderDetail, summary="Cancelar un pedido sin pagar"
)
def cancel_order(
    code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OrderDetail:
    return order_service.detail(db, order_service.cancel_by_customer(db, user, code))


@router.post(
    "/orders/{code}/items/{item_id}/review",
    response_model=MyReviewOut,
    status_code=status.HTTP_201_CREATED,
    summary="Calificar un producto recibido",
)
def review_item(
    code: str,
    item_id: int,
    data: ReviewIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyReviewOut:
    review = review_service.create_review(db, user, code, item_id, data)
    return MyReviewOut.model_validate(review, from_attributes=True)


@router.post(
    "/orders/track", response_model=TrackOut, summary="Rastrear un pedido con código y correo"
)
@limiter.limit("10/minute")
def track_order(request: Request, data: TrackIn, db: Session = Depends(get_db)) -> TrackOut:
    return order_service.track(db, data.code, data.email)
