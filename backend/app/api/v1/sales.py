from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.sale import MarkSoldIn, MyReviewOut, ReviewIn, SaleOut, SalePage
from app.services import sales as sale_service

router = APIRouter(tags=["ventas"])


@router.post(
    "/listings/{listing_id}/mark-sold",
    response_model=SaleOut,
    summary="Marcar como vendida (con comprador o venta externa)",
)
def mark_sold(
    listing_id: int,
    data: MarkSoldIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SaleOut:
    sale = sale_service.mark_sold(db, user, listing_id, data.buyer_id, data.final_price)
    return sale_service.sale_out(sale, user)


@router.get("/me/purchases", response_model=SalePage, summary="Mis compras")
def purchases(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalePage:
    return sale_service.my_sales(db, user, False, page, page_size)


@router.get("/me/sales", response_model=SalePage, summary="Mis ventas")
def sales(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SalePage:
    return sale_service.my_sales(db, user, True, page, page_size)


@router.post(
    "/sales/{sale_id}/reviews",
    response_model=MyReviewOut,
    status_code=status.HTTP_201_CREATED,
    summary="Calificar a la otra parte de una venta",
)
def create_review(
    sale_id: int,
    data: ReviewIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyReviewOut:
    review = sale_service.create_review(db, user, sale_id, data.rating, data.comment)
    return MyReviewOut(
        id=review.id, rating=review.rating, comment=review.comment, created_at=review.created_at
    )
