"""Catálogo público de la tienda: tarjetas, ficha del producto, vistas, similares e impacto."""

import hashlib
import time
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import func, insert, select, update
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.errors import NotFound
from app.models.catalog import Category
from app.models.product import Condition, Product, ProductStatus, ProductView
from app.models.shop import Order, OrderItem, OrderStatus
from app.models.user import User
from app.schemas.catalog import CategoryRef
from app.schemas.product import ImpactOut, ProductCard, ProductDetail, ResolvedAttribute
from app.services.attributes import parse_schema, resolved_attributes
from app.services.catalog import breadcrumbs
from app.services.products import cover_out, image_out

S = ProductStatus


def favorite_ids(db: Session, viewer: User | None, product_ids: list[int]) -> set[int]:
    from app.services.favorites import favorite_ids as _favorite_ids

    return _favorite_ids(db, viewer, product_ids)


def to_card(product: Product, favorites: set[int] | None = None) -> ProductCard:
    return ProductCard(
        id=product.id,
        slug=product.slug,
        title=product.title,
        price=product.price,
        compare_at_price=product.compare_at_price,
        condition=product.condition,
        functional_status=product.functional_status,
        in_stock=product.status == S.active and product.stock > 0,
        stock=product.stock if product.status == S.active else 0,
        cover=cover_out(product),
        images_count=len(product.images),
        category=CategoryRef.model_validate(product.category, from_attributes=True),
        brand=product.brand,
        rating_avg=round(product.rating_avg, 1),
        rating_count=product.rating_count,
        is_featured=product.is_featured,
        warranty_months=product.warranty_months,
        published_at=product.published_at,
        is_favorite=bool(favorites and product.id in favorites),
    )


def to_cards(db: Session, products: list[Product], viewer: User | None) -> list[ProductCard]:
    favorites = favorite_ids(db, viewer, [p.id for p in products])
    return [to_card(p, favorites) for p in products]


def get_visible_product(db: Session, product_id: int, viewer: User | None) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise NotFound("No encontramos este producto.")
    if viewer is not None and viewer.is_admin:
        return product
    # Un archivado sigue visible (para quien lo compró o lo tiene en favoritos), sin venderse.
    if product.status == S.draft:
        raise NotFound("No encontramos este producto.")
    return product


def register_view(db: Session, product: Product, viewer: User | None, fingerprint: str) -> None:
    if product.status != S.active or (viewer is not None and viewer.is_admin):
        return
    key = f"u{viewer.id}" if viewer else hashlib.sha256(fingerprint.encode()).hexdigest()[:40]
    today = datetime.now(ZoneInfo(settings.timezone)).date()
    result = db.execute(
        insert(ProductView)
        .prefix_with("OR IGNORE")
        .values(product_id=product.id, viewer_key=key, view_date=today)
    )
    if getattr(result, "rowcount", 0):
        # Incremento atómico sin tocar updated_at.
        db.execute(
            update(Product)
            .where(Product.id == product.id)
            .values(views_count=Product.views_count + 1, updated_at=Product.updated_at)
            .execution_options(synchronize_session=False)
        )
    db.commit()


def max_quantity(product: Product) -> int:
    if product.status != S.active:
        return 0
    return min(product.stock, settings.max_quantity_per_item)


def to_detail(db: Session, product: Product, viewer: User | None) -> ProductDetail:
    favorites = favorite_ids(db, viewer, [product.id])
    schema = parse_schema(product.category.attribute_schema)
    card = to_card(product, favorites)
    return ProductDetail(
        **card.model_dump(),
        sku=product.sku,
        description=product.description,
        model=product.model,
        year=product.year,
        fault_description=product.fault_description,
        attributes=[
            ResolvedAttribute(**a) for a in resolved_attributes(schema, product.attributes or {})
        ],
        breadcrumbs=breadcrumbs(product.category),
        images=[image_out(i) for i in product.images],
        status=product.status,
        max_quantity=max_quantity(product),
    )


def similar_products(db: Session, product: Product, limit: int = 8) -> list[Product]:
    stmt = (
        select(Product)
        .where(
            Product.category_id == product.category_id,
            Product.status == S.active,
            Product.id != product.id,
        )
        .options(selectinload(Product.images))
    )
    order: list[Any] = [(Product.stock > 0).desc()]
    if product.price:
        order.append(func.abs(Product.price - product.price))
    order.append(Product.published_at.desc())
    return list(db.scalars(stmt.order_by(*order, Product.id.desc()).limit(limit)).unique())


def products_by_ids(db: Session, ids: list[int]) -> list[Product]:
    """Para el comparador: conserva el orden pedido y omite los que no se pueden ver."""
    if not ids:
        return []
    found = {
        p.id: p
        for p in db.scalars(
            select(Product)
            .where(Product.id.in_(ids), Product.status != S.draft)
            .options(selectinload(Product.images))
        ).unique()
    }
    return [found[i] for i in ids if i in found]


# --- Impacto ecológico ----------------------------------------------------------------------

_impact_cache: dict[str, tuple[float, ImpactOut]] = {}
IMPACT_TTL_SECONDS = 600


def impact_stats(db: Session) -> ImpactOut:
    cached = _impact_cache.get("impact")
    if cached and time.monotonic() - cached[0] < IMPACT_TTL_SECONDS:
        return cached[1]
    # Unidades usadas (no nuevas) de pedidos entregados × peso de referencia de su categoría.
    units, kg = db.execute(
        select(
            func.coalesce(func.sum(OrderItem.quantity), 0),
            func.coalesce(
                func.sum(OrderItem.quantity * func.coalesce(Category.avg_weight_kg, 0)), 0.0
            ),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .join(Product, Product.id == OrderItem.product_id)
        .join(Category, Category.id == Product.category_id)
        .where(Order.status == OrderStatus.delivered, OrderItem.condition != Condition.new.value)
    ).one()
    available = (
        db.scalar(
            select(func.count())
            .select_from(Product)
            .where(Product.status == S.active, Product.stock > 0)
        )
        or 0
    )
    result = ImpactOut(
        items_reused=int(units), kg_reused=round(float(kg), 1), products_available=available
    )
    _impact_cache["impact"] = (time.monotonic(), result)
    return result


def clear_impact_cache() -> None:
    _impact_cache.clear()
