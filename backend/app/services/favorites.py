from sqlalchemy import delete, select, update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session, selectinload

from app.models.favorite import Favorite
from app.models.product import Product, ProductStatus
from app.models.user import User
from app.schemas.product import ProductPage
from app.services.pagination import paginate


def _bump(db: Session, product_id: int, delta: int) -> None:
    db.execute(
        update(Product)
        .where(Product.id == product_id)
        .values(
            favorites_count=Product.favorites_count + delta,
            updated_at=Product.updated_at,
        )
        .execution_options(synchronize_session=False)
    )


def add_favorite(db: Session, user: User, product_id: int) -> None:
    from app.services.storefront import get_visible_product

    product = get_visible_product(db, product_id, user)
    result = db.execute(
        insert(Favorite)
        .values(user_id=user.id, product_id=product.id)
        .on_conflict_do_nothing(index_elements=["user_id", "product_id"])
    )
    if getattr(result, "rowcount", 0):
        _bump(db, product.id, 1)
    db.commit()


def remove_favorite(db: Session, user: User, product_id: int) -> None:
    result = db.execute(
        delete(Favorite).where(Favorite.user_id == user.id, Favorite.product_id == product_id)
    )
    if getattr(result, "rowcount", 0):
        _bump(db, product_id, -1)
    db.commit()


def favorite_ids(db: Session, user: User | None, product_ids: list[int]) -> set[int]:
    if user is None or not product_ids:
        return set()
    rows = db.scalars(
        select(Favorite.product_id).where(
            Favorite.user_id == user.id, Favorite.product_id.in_(product_ids)
        )
    )
    return set(rows)


def my_favorites(db: Session, user: User, page: int, page_size: int) -> ProductPage:
    from app.services.storefront import to_card

    stmt = (
        select(Product)
        .join(Favorite, Favorite.product_id == Product.id)
        .where(Favorite.user_id == user.id, Product.status != ProductStatus.draft)
        .options(selectinload(Product.images))
        .order_by(Favorite.created_at.desc(), Product.id.desc())
    )
    items, total, page, page_size, pages = paginate(db, stmt, page, page_size)
    ids = {p.id for p in items}
    return ProductPage(
        items=[to_card(p, ids) for p in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


def favoriter_ids(db: Session, product_id: int) -> list[int]:
    """Clientes que tienen el producto en favoritos (avisos de precio e inventario)."""
    return list(db.scalars(select(Favorite.user_id).where(Favorite.product_id == product_id)))
