"""Productos de la tienda: administración desde el panel (ESPECIFICACION.md V2)."""

import re
import unicodedata
from datetime import datetime
from typing import BinaryIO
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import InvalidStateTransition, LimitExceeded, NotFound, ValidationFailed
from app.models.product import (
    Condition,
    FunctionalStatus,
    Product,
    ProductImage,
    ProductStatus,
)
from app.models.user import User
from app.schemas.catalog import CategoryRef
from app.schemas.product import (
    AdminProduct,
    AdminProductPage,
    AdminProductRow,
    CoverOut,
    ImageOut,
    ProductCreate,
    ProductUpdate,
)
from app.services import audit, notifications
from app.services import images as image_service
from app.services.attributes import parse_schema, validate_attributes
from app.services.catalog import require_leaf_category
from app.services.pagination import paginate

S = ProductStatus


# --- Utilidades -----------------------------------------------------------------------------


def slugify(text: str | None) -> str:
    if not text:
        return "producto"
    normalized = unicodedata.normalize("NFKD", text)
    ascii_text = normalized.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return slug[:100].rstrip("-") or "producto"


def current_year() -> int:
    return datetime.now(ZoneInfo(settings.timezone)).year


def title_issue(title: str | None) -> str | None:
    if not title or len(title) < 10:
        return "El nombre debe tener al menos 10 caracteres."
    letters = [c for c in title if c.isalpha()]
    if len(letters) >= 6 and sum(c.isupper() for c in letters) / len(letters) > 0.7:
        return "Evita escribir todo en mayúsculas."
    return None


def publish_issues(product: Product) -> dict[str, str]:
    """Todo lo que falta para que el producto pueda estar a la venta."""
    issues: dict[str, str] = {}
    if err := title_issue(product.title):
        issues["title"] = err
    if not product.description or len(product.description) < 30:
        issues["description"] = "La descripción debe tener al menos 30 caracteres."
    if product.condition is None:
        issues["condition"] = "Elige el estado del producto."
    if product.condition != Condition.new:
        if product.functional_status is None:
            issues["functional_status"] = "Indica si el producto funciona."
        elif product.functional_status != FunctionalStatus.working and (
            not product.fault_description or len(product.fault_description) < 10
        ):
            issues["fault_description"] = "Describe la falla (al menos 10 caracteres)."
    if product.price is None:
        issues["price"] = "Ponle un precio."
    elif product.compare_at_price is not None and product.compare_at_price <= product.price:
        issues["compare_at_price"] = "El precio antes debe ser mayor al precio de venta."
    schema = parse_schema(product.category.attribute_schema)
    _, attr_errors = validate_attributes(schema, product.attributes, partial=False)
    issues.update(attr_errors)
    if not product.images:
        issues["images"] = "Agrega al menos una foto."
    return issues


def get_product(db: Session, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None:
        raise NotFound("No encontramos ese producto.")
    return product


# --- Serialización --------------------------------------------------------------------------


def image_out(image: ProductImage) -> ImageOut:
    return ImageOut(
        id=image.id,
        sm=image.url("sm"),
        md=image.url("md"),
        lg=image.url("lg"),
        width=image.width,
        height=image.height,
        position=image.position,
    )


def cover_out(product: Product) -> CoverOut | None:
    cover = product.cover
    if cover is None:
        return None
    return CoverOut(sm=cover.url("sm"), md=cover.url("md"), width=cover.width, height=cover.height)


def admin_view(product: Product) -> AdminProduct:
    return AdminProduct(
        id=product.id,
        slug=product.slug,
        status=product.status,
        category_id=product.category_id,
        category=CategoryRef.model_validate(product.category, from_attributes=True),
        sku=product.sku,
        title=product.title,
        description=product.description,
        brand=product.brand,
        model=product.model,
        year=product.year,
        condition=product.condition,
        functional_status=product.functional_status,
        fault_description=product.fault_description,
        price=product.price,
        compare_at_price=product.compare_at_price,
        stock=product.stock,
        attributes=product.attributes or {},
        warranty_months=product.warranty_months,
        is_featured=product.is_featured,
        images=[image_out(i) for i in product.images],
        views_count=product.views_count,
        favorites_count=product.favorites_count,
        sold_count=product.sold_count,
        rating_avg=round(product.rating_avg, 2),
        rating_count=product.rating_count,
        published_at=product.published_at,
        created_at=product.created_at,
        updated_at=product.updated_at,
        publish_issues=publish_issues(product),
    )


def admin_row(product: Product) -> AdminProductRow:
    return AdminProductRow(
        id=product.id,
        slug=product.slug,
        sku=product.sku,
        title=product.title,
        price=product.price,
        stock=product.stock,
        status=product.status,
        is_featured=product.is_featured,
        cover=cover_out(product),
        category=CategoryRef.model_validate(product.category, from_attributes=True),
        sold_count=product.sold_count,
        updated_at=product.updated_at,
    )


# --- Listado del panel ----------------------------------------------------------------------


def list_products(
    db: Session,
    *,
    status: ProductStatus | None,
    q: str | None,
    low_stock: bool,
    page: int,
    page_size: int,
) -> AdminProductPage:
    stmt = select(Product).options(selectinload(Product.images))
    if status is not None:
        stmt = stmt.where(Product.status == status)
    if q:
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.title).like(like),
                func.lower(Product.brand).like(like),
                func.lower(Product.sku).like(like),
                func.lower(Product.model).like(like),
            )
        )
    if low_stock:
        stmt = stmt.where(Product.status == S.active, Product.stock <= settings.low_stock_threshold)
    stmt = stmt.order_by(Product.updated_at.desc(), Product.id.desc())
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    counts = dict.fromkeys((s.value for s in S), 0)
    for st, n in db.execute(select(Product.status, func.count()).group_by(Product.status)):
        counts[str(st)] = n
    return AdminProductPage(
        items=[admin_row(p) for p in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        counts=counts,
    )


# --- Casos de uso ---------------------------------------------------------------------------


def create_draft(db: Session, admin: User, data: ProductCreate, ip: str | None) -> Product:
    category = require_leaf_category(db, data.category_id)
    product = Product(
        category_id=category.id,
        title=data.title or None,
        slug=slugify(data.title),
        attributes={},
        status=S.draft,
    )
    product.category = category
    db.add(product)
    db.flush()
    audit.record(db, admin, "product.create", "product", product.id, ip)
    db.commit()
    db.refresh(product)
    return product


def _notify_favoriters(db: Session, product: Product, type_: str, title: str, body: str) -> None:
    from app.services.favorites import favoriter_ids

    for user_id in favoriter_ids(db, product.id):
        notifications.notify(
            db,
            user_id,
            type_,
            title,
            body,
            f"/p/{product.id}/{product.slug}",
            product_id=product.id,
        )


def update_product(
    db: Session, admin: User, product_id: int, data: ProductUpdate, ip: str | None
) -> Product:
    product = get_product(db, product_id)
    changes = data.model_dump(exclude_unset=True)
    errors: dict[str, str] = {}

    new_category_id = changes.pop("category_id", None)
    if new_category_id is not None and new_category_id != product.category_id:
        category = require_leaf_category(db, new_category_id)
        product.category_id = category.id
        product.category = category
        schema = parse_schema(category.attribute_schema)
        product.attributes = {
            k: v for k, v in (product.attributes or {}).items() if schema.field(k)
        }

    if (year := changes.get("year")) is not None and year > current_year():
        errors["year"] = f"El año no puede ser mayor a {current_year()}."

    if "attributes" in changes:
        schema = parse_schema(product.category.attribute_schema)
        cleaned, attr_errors = validate_attributes(
            schema, changes.pop("attributes") or {}, partial=True
        )
        errors.update(attr_errors)
        if not attr_errors:
            product.attributes = cleaned

    if errors:
        db.rollback()
        raise ValidationFailed(fields=errors)

    for field in ("is_featured", "stock"):
        if field in changes and changes[field] is None:
            changes.pop(field)
    if product.status != S.draft and "title" in changes and changes["title"] is None:
        changes.pop("title")

    old_price, old_stock = product.price, product.stock
    for field, value in changes.items():
        if isinstance(value, str) and not value:
            value = None
        setattr(product, field, value)
    if "title" in changes:
        product.slug = slugify(product.title)
    if product.functional_status == FunctionalStatus.working:
        product.fault_description = None
    if product.condition == Condition.new:
        product.functional_status = FunctionalStatus.working
        product.fault_description = None

    if product.status == S.active:
        issues = publish_issues(product)
        if issues:
            db.rollback()
            raise ValidationFailed(fields=issues)
        _after_change(db, product, old_price, old_stock)

    audit.record(
        db, admin, "product.update", "product", product.id, ip, fields=sorted(changes.keys())
    )
    _commit_unique_sku(db)
    db.refresh(product)
    return product


def _after_change(db: Session, product: Product, old_price: int | None, old_stock: int) -> None:
    """Avisos a quienes lo tienen en favoritos: bajó de precio o volvió a haber inventario."""
    if old_price is not None and product.price is not None and product.price < old_price:
        product.price_dropped_at = utcnow()
        _notify_favoriters(
            db,
            product,
            "price_drop",
            "Bajó de precio un favorito",
            f"«{product.title}» ahora cuesta menos.",
        )
    if old_stock == 0 and product.stock > 0:
        _notify_favoriters(
            db,
            product,
            "back_in_stock",
            "Volvió un favorito",
            f"«{product.title}» ya está disponible otra vez.",
        )


def _commit_unique_sku(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if "sku" in str(exc.orig).lower():
            raise ValidationFailed(fields={"sku": "Ya hay otro producto con ese SKU."}) from exc
        raise


def set_stock(db: Session, admin: User, product_id: int, stock: int, ip: str | None) -> Product:
    product = get_product(db, product_id)
    old = product.stock
    product.stock = stock
    if product.status == S.active:
        _after_change(db, product, product.price, old)
    audit.record(db, admin, "product.stock", "product", product.id, ip, before=old, after=stock)
    db.commit()
    db.refresh(product)
    return product


def publish(db: Session, admin: User, product_id: int, ip: str | None) -> Product:
    product = get_product(db, product_id)
    if product.status == S.active:
        raise InvalidStateTransition("Este producto ya está a la venta.")
    issues = publish_issues(product)
    if issues:
        raise ValidationFailed("Aún faltan algunos datos para publicar.", fields=issues)
    product.status = S.active
    product.published_at = product.published_at or utcnow()
    audit.record(db, admin, "product.publish", "product", product.id, ip)
    db.commit()
    db.refresh(product)
    return product


def archive(db: Session, admin: User, product_id: int, ip: str | None) -> Product:
    product = get_product(db, product_id)
    if product.status == S.archived:
        raise InvalidStateTransition("Este producto ya está archivado.")
    product.status = S.archived
    product.is_featured = False
    audit.record(db, admin, "product.archive", "product", product.id, ip)
    db.commit()
    db.refresh(product)
    return product


# --- Fotos ----------------------------------------------------------------------------------


def add_image(
    db: Session, admin: User, product_id: int, stream: BinaryIO, ip: str | None
) -> ProductImage:
    product = get_product(db, product_id)
    if len(product.images) >= settings.max_images_per_product:
        raise LimitExceeded(f"Puedes subir máximo {settings.max_images_per_product} fotos.")
    data = image_service.read_limited(stream)
    stored = image_service.store_product_image(product.id, data)
    image = ProductImage(
        product_id=product.id,
        key=stored.key,
        width=stored.width,
        height=stored.height,
        position=len(product.images),
    )
    product.images.append(image)
    try:
        db.commit()
    except Exception:
        image_service.delete_image(stored.key)
        raise
    db.refresh(image)
    return image


def delete_image(db: Session, admin: User, product_id: int, image_id: int) -> None:
    product = get_product(db, product_id)
    image = next((i for i in product.images if i.id == image_id), None)
    if image is None:
        raise NotFound("No encontramos esa foto.")
    if product.status == S.active and len(product.images) == 1:
        raise InvalidStateTransition("Un producto a la venta necesita al menos una foto.")
    key = image.key
    product.images.remove(image)
    for position, remaining in enumerate(product.images):
        remaining.position = position
    db.commit()
    image_service.delete_image(key)


def reorder_images(
    db: Session, admin: User, product_id: int, image_ids: list[int]
) -> list[ProductImage]:
    product = get_product(db, product_id)
    current = {i.id: i for i in product.images}
    if sorted(image_ids) != sorted(current):
        raise ValidationFailed(
            fields={"image_ids": "La lista debe incluir todas las fotos, una sola vez."}
        )
    for position, image_id in enumerate(image_ids):
        current[image_id].position = position
    db.commit()
    db.expire(product, ["images"])
    return list(product.images)
