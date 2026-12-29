"""Búsqueda pública de productos con SQLite FTS5 y filtros (ESPECIFICACION.md §9 y V2).

Todo el SQL específico de SQLite de la búsqueda vive aquí.
"""

import math
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any, Literal

from sqlalchemy import (
    CTE,
    Column,
    Float,
    Integer,
    MetaData,
    Select,
    Table,
    case,
    cast,
    func,
    literal,
    literal_column,
    select,
    text,
)
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ValidationFailed
from app.models.catalog import Category
from app.models.product import Condition, FunctionalStatus, Product, ProductStatus
from app.services.attributes import parse_schema
from app.services.catalog import get_category_by_slug
from app.services.pagination import clamp_page

SortOption = Literal[
    "relevance", "recent", "price_asc", "price_desc", "popular", "rating", "discount"
]

# Tabla virtual FTS5 (fuera de Base.metadata para que Alembic la ignore).
_fts_metadata = MetaData()
products_fts = Table("products_fts", _fts_metadata, Column("rowid", Integer, primary_key=True))

_TOKEN = re.compile(r"\w+", re.UNICODE)
# Clave sin tildes → prefijo adicional que se busca (OR). "televis" cubre televisor y televisión.
SYNONYMS = {
    "tv": "televis",
    "tele": "televis",
    "televisor": "televis",
    "television": "televis",
    "refrigerador": "nevera",
    "nevecon": "nevera",
    "pc": "computador",
    "laptop": "portatil",
    "celu": "celular",
}


def _strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def _singular(token: str) -> str:
    if len(token) > 5 and token.endswith("es"):
        return token[:-2]  # televisores → televisor
    if len(token) > 4 and token.endswith("s"):
        return token[:-1]  # lavadoras → lavadora
    return token


def build_fts_query(q: str | None) -> str | None:
    """Convierte texto libre en una expresión FTS5 segura (nunca se pasa el texto crudo)."""
    if not q:
        return None
    terms: list[str] = []
    for raw in _TOKEN.findall(q.lower())[:8]:
        raw = raw.replace("_", "")
        if len(raw) < 2:
            continue
        options = {_singular(raw)}
        plain = _strip_accents(raw)
        synonym = SYNONYMS.get(plain) or SYNONYMS.get(_singular(plain))
        if synonym:
            options.add(synonym)
        terms.append("(" + " OR ".join(f'"{o}"*' for o in sorted(options)) + ")")
    return " AND ".join(terms) or None


@dataclass
class SearchParams:
    q: str | None = None
    category: str | None = None
    price_min: int | None = None
    price_max: int | None = None
    condition: list[Condition] = field(default_factory=list)
    functional_status: list[FunctionalStatus] = field(default_factory=list)
    brand: str | None = None
    in_stock: bool | None = None
    with_warranty: bool | None = None
    featured: bool | None = None
    on_sale: bool | None = None
    attrs: dict[str, str] = field(default_factory=dict)
    sort: SortOption = "recent"
    page: int = 1
    page_size: int = 24


def parse_list[E](raw: str | None, enum: type[E], name: str) -> list[E]:
    if not raw:
        return []
    out = []
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            out.append(enum(part))  # type: ignore[call-arg]
        except ValueError as exc:
            raise ValidationFailed(fields={name: f"Valor no válido: {part}."}) from exc
    return out


def _apply_attribute_filters(
    stmt: Select[Any], category: Category | None, attrs: dict[str, str]
) -> Select[Any]:
    if not attrs:
        return stmt
    if category is None or category.parent_id is None:
        raise ValidationFailed(
            fields={"attrs": "Los filtros de características requieren una categoría específica."}
        )
    schema = parse_schema(category.attribute_schema)
    errors: dict[str, str] = {}
    for param, raw in attrs.items():
        key = param.removeprefix("attr_")
        bound: str | None = None
        for suffix in ("_min", "_max"):
            base = key.removesuffix(suffix)
            if key.endswith(suffix) and schema.field(base):
                key, bound = base, suffix
                break
        fld = schema.field(key)
        if fld is None or not fld.filterable:
            errors[param] = "Filtro no válido para esta categoría."
            continue
        # La ruta JSON se arma solo con claves de la lista blanca del esquema.
        path = literal(f"$.{fld.key}")
        value_expr = func.json_extract(Product.attributes, path)
        if fld.type == "number":
            try:
                number = float(raw.replace(",", "."))
            except ValueError:
                errors[param] = "Debe ser un número."
                continue
            numeric = cast(value_expr, Float)
            if bound == "_min":
                stmt = stmt.where(numeric >= number)
            elif bound == "_max":
                stmt = stmt.where(numeric <= number)
            else:
                stmt = stmt.where(numeric == number)
        elif bound:
            errors[param] = "Este filtro no admite rangos."
        elif fld.type == "boolean":
            if raw.lower() not in {"true", "false"}:
                errors[param] = "Debe ser true o false."
                continue
            stmt = stmt.where(value_expr == (1 if raw.lower() == "true" else 0))
        elif fld.type == "select":
            options = [o.strip() for o in raw.split("|") if o.strip()]
            if not options or any(o not in (fld.options or []) for o in options):
                errors[param] = "Opción no válida."
                continue
            stmt = stmt.where(value_expr.in_(options))
        else:
            stmt = stmt.where(func.lower(value_expr) == raw.strip().lower())
    if errors:
        raise ValidationFailed(fields=errors)
    return stmt


def build_search(db: Session, p: SearchParams) -> tuple[Select[Any], CTE | None]:
    """Arma la consulta filtrada. Devuelve (stmt sin orden, CTE de coincidencias FTS o None)."""
    stmt = select(Product).where(Product.status == ProductStatus.active)

    hits: CTE | None = None
    fts = build_fts_query(p.q)
    if fts:
        # MATERIALIZED obliga a SQLite a consultar el índice FTS una sola vez; unido
        # directamente, el planificador puede evaluar el MATCH fila por fila (muy lento).
        hits = (
            select(
                products_fts.c.rowid.label("id"),
                literal_column("bm25(products_fts, 10.0, 1.0, 5.0, 5.0)").label("rank"),
            )
            .where(text("products_fts MATCH :fts").bindparams(fts=fts))
            .cte("fts_hits")
            .prefix_with("MATERIALIZED")
        )
        stmt = stmt.join(hits, hits.c.id == Product.id)

    category: Category | None = None
    if p.category:
        category = get_category_by_slug(db, p.category)
        ids = [category.id] + [c.id for c in category.children]
        stmt = stmt.where(Product.category_id.in_(ids))

    if p.price_min is not None:
        stmt = stmt.where(Product.price >= p.price_min)
    if p.price_max is not None:
        stmt = stmt.where(Product.price <= p.price_max)
    if p.condition:
        stmt = stmt.where(Product.condition.in_(p.condition))
    if p.functional_status:
        stmt = stmt.where(Product.functional_status.in_(p.functional_status))
    if p.brand:
        stmt = stmt.where(func.lower(Product.brand) == p.brand.strip().lower())
    if p.in_stock:
        stmt = stmt.where(Product.stock > 0)
    if p.with_warranty:
        stmt = stmt.where(Product.warranty_months > 0)
    if p.featured:
        stmt = stmt.where(Product.is_featured.is_(True))
    if p.on_sale:
        stmt = stmt.where(
            Product.compare_at_price.is_not(None),
            Product.price.is_not(None),
            Product.compare_at_price > Product.price,
        )

    stmt = _apply_attribute_filters(stmt, category, p.attrs)
    return stmt, hits


def _order(stmt: Select[Any], sort: SortOption, hits: CTE | None) -> Select[Any]:
    # Los agotados van al final en cualquier orden.
    stmt = stmt.order_by((Product.stock > 0).desc())
    if sort == "relevance" and hits is not None:
        return stmt.order_by(hits.c.rank.asc(), Product.id.desc())
    if sort == "price_asc":
        return stmt.order_by(Product.price.asc(), Product.id.desc())
    if sort == "price_desc":
        return stmt.order_by(Product.price.desc(), Product.id.desc())
    if sort == "popular":
        return stmt.order_by(
            Product.sold_count.desc(), Product.favorites_count.desc(), Product.id.desc()
        )
    if sort == "discount":
        # Mayor porcentaje de descuento primero; los que no tienen descuento al final.
        discount = case(
            (
                Product.compare_at_price > Product.price,
                (Product.compare_at_price - Product.price) * 1.0 / Product.compare_at_price,
            ),
            else_=0.0,
        )
        return stmt.order_by(discount.desc(), Product.id.desc())
    if sort == "rating":
        return stmt.order_by(
            Product.rating_avg.desc(), Product.rating_count.desc(), Product.id.desc()
        )
    return stmt.order_by(Product.published_at.desc(), Product.id.desc())


def search_products(db: Session, p: SearchParams) -> tuple[list[Product], int, int, int, int]:
    stmt, hits = build_search(db, p)
    page, page_size = clamp_page(p.page, p.page_size)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    ordered = _order(stmt, p.sort, hits).options(selectinload(Product.images))
    items = list(db.scalars(ordered.limit(page_size).offset((page - 1) * page_size)).unique())
    pages = math.ceil(total / page_size) if total else 0
    return items, total, page, page_size, pages
