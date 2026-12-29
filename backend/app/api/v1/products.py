from typing import Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import client_ip, get_optional_user
from app.core.database import get_db
from app.core.rate_limit import limiter
from app.models.product import Condition, FunctionalStatus
from app.models.user import User
from app.schemas.product import ImpactOut, ProductCard, ProductDetail, ProductPage, ReviewPage
from app.services import reviews as review_service
from app.services import storefront
from app.services.search import SearchParams, parse_list, search_products

router = APIRouter(tags=["catálogo"])


@router.get(
    "/products",
    response_model=ProductPage,
    summary="Buscar productos a la venta",
    description=(
        "Listas separadas por coma en condition y functional_status. Filtros de ficha técnica "
        "con una categoría hoja: attr_<clave>=valor (selección: varias opciones separadas por |; "
        "booleano: true/false) y attr_<clave>_min / _max para números."
    ),
)
@limiter.limit("120/minute")
def search(
    request: Request,
    q: str | None = Query(None, max_length=100),
    category: str | None = Query(None, max_length=80),
    price_min: int | None = Query(None, ge=0),
    price_max: int | None = Query(None, ge=0),
    condition: str | None = Query(None, description="new,like_new,good,fair,for_parts"),
    functional_status: str | None = Query(None),
    brand: str | None = Query(None, max_length=40),
    in_stock: bool | None = None,
    with_warranty: bool | None = None,
    featured: bool | None = None,
    on_sale: bool | None = Query(None, description="Solo productos con descuento"),
    sort: Literal[
        "relevance", "recent", "price_asc", "price_desc", "popular", "rating", "discount"
    ] = "recent",
    page: int = Query(1, ge=1, le=500),
    page_size: int = Query(24, ge=1, le=48),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ProductPage:
    attrs = {k: v for k, v in request.query_params.items() if k.startswith("attr_")}
    params = SearchParams(
        q=q,
        category=category,
        price_min=price_min,
        price_max=price_max,
        condition=parse_list(condition, Condition, "condition"),
        functional_status=parse_list(functional_status, FunctionalStatus, "functional_status"),
        brand=brand,
        in_stock=in_stock,
        with_warranty=with_warranty,
        featured=featured,
        on_sale=on_sale,
        attrs=attrs,
        sort=sort,
        page=page,
        page_size=page_size,
    )
    items, total, page, page_size, pages = search_products(db, params)
    return ProductPage(
        items=storefront.to_cards(db, items, viewer),
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/products/compare", response_model=list[ProductDetail], summary="Comparar productos")
def compare(
    ids: str = Query(..., max_length=60, description="Hasta 4 ids separados por coma"),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> list[ProductDetail]:
    wanted: list[int] = []
    for part in ids.split(","):
        if part.strip().isdigit() and int(part) not in wanted:
            wanted.append(int(part))
    products = storefront.products_by_ids(db, wanted[:4])
    return [storefront.to_detail(db, p, viewer) for p in products]


@router.get(
    "/products/{product_id}",
    response_model=ProductDetail,
    summary="Ficha de un producto (registra la vista)",
)
def detail(
    request: Request,
    product_id: int,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ProductDetail:
    product = storefront.get_visible_product(db, product_id, viewer)
    fingerprint = f"{client_ip(request)}|{request.headers.get('user-agent', '')}"
    storefront.register_view(db, product, viewer, fingerprint)
    db.refresh(product)
    return storefront.to_detail(db, product, viewer)


@router.get(
    "/products/{product_id}/similar",
    response_model=list[ProductCard],
    summary="Productos parecidos",
)
def similar(
    product_id: int,
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> list[ProductCard]:
    product = storefront.get_visible_product(db, product_id, viewer)
    return storefront.to_cards(db, storefront.similar_products(db, product), viewer)


@router.get(
    "/products/{product_id}/reviews",
    response_model=ReviewPage,
    summary="Reseñas de compradores verificados",
)
def product_reviews(
    product_id: int,
    page: int = Query(1, ge=1, le=500),
    page_size: int = Query(10, ge=1, le=50),
    viewer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> ReviewPage:
    storefront.get_visible_product(db, product_id, viewer)
    return review_service.product_reviews(db, product_id, page, page_size)


@router.get("/stats/impact", response_model=ImpactOut, summary="Impacto ecológico estimado")
def impact(response: Response, db: Session = Depends(get_db)) -> ImpactOut:
    response.headers["Cache-Control"] = "public, max-age=300"
    return storefront.impact_stats(db)
