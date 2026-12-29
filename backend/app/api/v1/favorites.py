from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.product import ProductPage
from app.services import favorites as favorite_service

router = APIRouter(tags=["favoritos"])


@router.get("/me/favorites", response_model=ProductPage, summary="Mis favoritos")
def my_favorites(
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProductPage:
    return favorite_service.my_favorites(db, user, page, page_size)


@router.put(
    "/products/{product_id}/favorite",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Guardar en favoritos (idempotente)",
)
def add_favorite(
    product_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    favorite_service.add_favorite(db, user, product_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/products/{product_id}/favorite",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Quitar de favoritos (idempotente)",
)
def remove_favorite(
    product_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    favorite_service.remove_favorite(db, user, product_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
