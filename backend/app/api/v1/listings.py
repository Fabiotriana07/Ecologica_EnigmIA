from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import limiter, user_key
from app.models.listing import ListingStatus
from app.models.user import User
from app.schemas.listing import (
    ImageOrderIn,
    ImageOut,
    ListingCreate,
    ListingUpdate,
    MyListingsOut,
    OwnerListing,
)
from app.services import listings as listing_service

router = APIRouter(tags=["publicaciones"])


@router.post(
    "/listings",
    response_model=OwnerListing,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un borrador",
)
@limiter.limit("20/minute", key_func=user_key)
def create_listing(
    request: Request,
    data: ListingCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnerListing:
    listing = listing_service.create_draft(db, user, data)
    return listing_service.owner_view(listing)


@router.get("/me/listings", response_model=MyListingsOut, summary="Mis publicaciones")
def my_listings(
    status_filter: ListingStatus | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(24, ge=1, le=48),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MyListingsOut:
    return listing_service.my_listings(db, user, status_filter, page, page_size)


@router.get(
    "/me/listings/{listing_id}",
    response_model=OwnerListing,
    summary="Una de mis publicaciones (para editarla)",
)
def my_listing(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return listing_service.owner_view(listing_service.get_owned_listing(db, user, listing_id))


@router.patch("/listings/{listing_id}", response_model=OwnerListing, summary="Editar")
def update_listing(
    listing_id: int,
    data: ListingUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OwnerListing:
    return listing_service.owner_view(listing_service.update_listing(db, user, listing_id, data))


@router.delete(
    "/listings/{listing_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar (borrado lógico)",
)
def delete_listing(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> Response:
    listing_service.delete_listing(db, user, listing_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/listings/{listing_id}/publish", response_model=OwnerListing, summary="Publicar")
def publish(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return listing_service.owner_view(listing_service.publish(db, user, listing_id))


@router.post("/listings/{listing_id}/pause", response_model=OwnerListing, summary="Pausar")
def pause(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return listing_service.owner_view(listing_service.pause(db, user, listing_id))


@router.post("/listings/{listing_id}/resume", response_model=OwnerListing, summary="Reanudar")
def resume(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return listing_service.owner_view(listing_service.resume(db, user, listing_id))


@router.post("/listings/{listing_id}/renew", response_model=OwnerListing, summary="Renovar")
def renew(
    listing_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> OwnerListing:
    return listing_service.owner_view(listing_service.renew(db, user, listing_id))


@router.post(
    "/listings/{listing_id}/images",
    response_model=ImageOut,
    status_code=status.HTTP_201_CREATED,
    summary="Subir una foto (JPG, PNG o WebP)",
)
@limiter.limit("30/minute", key_func=user_key)
def upload_image(
    request: Request,
    listing_id: int,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ImageOut:
    image = listing_service.add_image(db, user, listing_id, file.file)
    return listing_service.image_out(image)


@router.delete(
    "/listings/{listing_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Borrar una foto",
)
def delete_image(
    listing_id: int,
    image_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    listing_service.delete_image(db, user, listing_id, image_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put(
    "/listings/{listing_id}/images/order",
    response_model=list[ImageOut],
    summary="Reordenar fotos (la primera es la portada)",
)
def reorder_images(
    listing_id: int,
    data: ImageOrderIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ImageOut]:
    images = listing_service.reorder_images(db, user, listing_id, data.image_ids)
    return [listing_service.image_out(i) for i in images]
