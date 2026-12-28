from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import client_ip, get_optional_user
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.listing import Condition, DeliveryOption, FunctionalStatus
from app.models.user import User
from app.schemas.public import ImpactOut, ListingCard, ListingDetail, ListingPage
from app.services import public_listings as public
from app.services.search import SearchParams, parse_list, search_listings

router = APIRouter(tags=["explorar"])


@router.get(
    "/listings",
    response_model=ListingPage,
    summary="Buscar publicaciones activas",
    description=(
        "Listas separadas por coma en condition, functional_status y delivery. "
        "Filtros de ficha técnica con una categoría hoja: attr_<clave>=valor (selección: "
        "varias opciones separadas por |; booleano: true/false) y attr_<clave>_min / _max "
        "para números."
    ),
)
@limiter.limit("120/minute")
def search(
    request: Request,
    q: str | None = Query(None, max_length=100),
    category: str | None = Query(None, max_length=80),
    department_id: int | None = None,
    city_id: int | None = None,
    price_min: int | None = Query(None, ge=0),
    price_max: int | None = Query(None, ge=0),
    condition: str | None = Query(None, description="like_new,good,fair,for_parts"),
    functional_status: str | None = Query(None),
    delivery: str | None = Query(None),
    brand: str | None = Query(None, max_length=40),
    negotiable: bool | None = None,
    with_warranty: bool | None = None,
    sort: Literal["relevance", "recent", "price_asc", "price_desc", "popular"] = "recent",
    page: int = Query(1, ge=1, le=500),
    page_size: int = Query(24, ge=1, le=48),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ListingPage:
    attrs = {k: v for k, v in request.query_params.items() if k.startswith("attr_")}
    params = SearchParams(
        q=q,
        category=category,
        department_id=department_id,
        city_id=city_id,
        price_min=price_min,
        price_max=price_max,
        condition=parse_list(condition, Condition, "condition"),
        functional_status=parse_list(functional_status, FunctionalStatus, "functional_status"),
        delivery=parse_list(delivery, DeliveryOption, "delivery"),
        brand=brand,
        negotiable=negotiable,
        with_warranty=with_warranty,
        attrs=attrs,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    items, total, page, page_size, pages = search_listings(db, params)
    return ListingPage(
        items=public.to_cards(db, items, viewer),
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get(
    "/listings/{listing_id}",
    response_model=ListingDetail,
    summary="Detalle de una publicación (registra la vista)",
)
def detail(
    request: Request,
    listing_id: int,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ListingDetail:
    listing = public.get_visible_listing(db, listing_id, viewer)
    fingerprint = f"{client_ip(request)}|{request.headers.get('user-agent', '')}"
    public.register_view(db, listing, viewer, fingerprint)
    db.refresh(listing)
    return public.to_detail(db, listing, viewer)


@router.get(
    "/listings/{listing_id}/similar",
    response_model=list[ListingCard],
    summary="Publicaciones parecidas",
)
def similar(
    listing_id: int,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> list[ListingCard]:
    listing = public.get_visible_listing(db, listing_id, viewer)
    return public.to_cards(db, public.similar_listings(db, listing), viewer)


@router.get("/stats/impact", response_model=ImpactOut, summary="Impacto ecológico estimado")
def impact(response: Response, db: Session = Depends(get_db)) -> ImpactOut:
    response.headers["Cache-Control"] = "public, max-age=300"
    return public.impact_stats(db)
