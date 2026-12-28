from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_optional_user
from app.core.database import get_db
from app.models.user import User
from app.schemas.public import ListingPage, PublicProfile, ReviewPage
from app.services import profiles as profile_service

router = APIRouter(prefix="/users", tags=["perfiles"])


@router.get("/{user_id}", response_model=PublicProfile, summary="Perfil público")
def profile(user_id: int, db: Session = Depends(get_db)) -> PublicProfile:
    return profile_service.public_profile(db, user_id)


@router.get(
    "/{user_id}/listings", response_model=ListingPage, summary="Publicaciones activas de alguien"
)
def listings(
    user_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=48),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ListingPage:
    return profile_service.user_listings(db, user_id, viewer, page, page_size)


@router.get("/{user_id}/reviews", response_model=ReviewPage, summary="Reseñas recibidas")
def reviews(
    user_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=48),
    db: Session = Depends(get_db),
) -> ReviewPage:
    return profile_service.user_reviews(db, user_id, page, page_size)
