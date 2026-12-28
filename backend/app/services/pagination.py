import math
from typing import Any

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

MAX_PAGE_SIZE = 48


def clamp_page(page: int, page_size: int) -> tuple[int, int]:
    return max(page, 1), min(max(page_size, 1), MAX_PAGE_SIZE)


def paginate(
    db: Session, stmt: Select[Any], page: int, page_size: int
) -> tuple[list[Any], int, int, int, int]:
    """Devuelve (items, total, page, page_size, pages)."""
    page, page_size = clamp_page(page, page_size)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    items = list(db.scalars(stmt.limit(page_size).offset((page - 1) * page_size)).unique())
    pages = math.ceil(total / page_size) if total else 0
    return items, total, page, page_size, pages
