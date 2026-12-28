import unicodedata

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import NotFound, ValidationFailed
from app.models.catalog import Category, City, Department
from app.schemas.catalog import CategoryOut, CategoryRef, CityOut


def strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFD", text)
    return "".join(c for c in normalized if unicodedata.category(c) != "Mn").lower()


# --- Categorías ------------------------------------------------------------------------------


def category_tree(db: Session, include_inactive: bool = False) -> list[CategoryOut]:
    stmt = select(Category).options(selectinload(Category.children)).order_by(Category.sort_order)
    roots = [c for c in db.scalars(stmt).unique() if c.parent_id is None]
    out = []
    for root in roots:
        if not include_inactive and not root.is_active:
            continue
        children = [
            CategoryOut.model_validate(child, from_attributes=True).model_copy(
                update={"children": []}
            )
            for child in root.children
            if include_inactive or child.is_active
        ]
        node = CategoryOut.model_validate(root, from_attributes=True).model_copy(
            update={"children": children}
        )
        out.append(node)
    return out


def get_category_by_slug(db: Session, slug: str) -> Category:
    category = db.scalar(
        select(Category)
        .where(Category.slug == slug, Category.is_active.is_(True))
        .options(selectinload(Category.children))
    )
    if category is None:
        raise NotFound("No encontramos esa categoría.")
    return category


def breadcrumbs(category: Category) -> list[CategoryRef]:
    chain = []
    node: Category | None = category
    while node is not None:
        chain.append(CategoryRef.model_validate(node, from_attributes=True))
        node = node.parent
    return list(reversed(chain))


def category_out(category: Category) -> CategoryOut:
    children = [
        CategoryOut.model_validate(c, from_attributes=True).model_copy(update={"children": []})
        for c in category.children
        if c.is_active
    ]
    return CategoryOut.model_validate(category, from_attributes=True).model_copy(
        update={"children": children}
    )


def require_leaf_category(db: Session, category_id: int) -> Category:
    category = db.get(Category, category_id)
    if category is None or not category.is_active:
        raise ValidationFailed(fields={"category_id": "Elige una categoría válida."})
    if category.parent_id is None:
        raise ValidationFailed(fields={"category_id": "Elige una subcategoría más específica."})
    return category


def descendant_ids(db: Session, category: Category) -> list[int]:
    if category.parent_id is not None:
        return [category.id]
    return [category.id, *[c.id for c in category.children]]


# --- Ubicaciones ----------------------------------------------------------------------------


def city_out(city: City) -> CityOut:
    return CityOut(
        id=city.id,
        name=city.name,
        department_id=city.department_id,
        department=city.department.name,
    )


def list_departments(db: Session) -> list[Department]:
    return list(db.scalars(select(Department).order_by(Department.name)))


def list_cities(db: Session, department_id: int) -> list[CityOut]:
    if db.get(Department, department_id) is None:
        raise NotFound("No encontramos ese departamento.")
    cities = db.scalars(select(City).where(City.department_id == department_id).order_by(City.name))
    return [city_out(c) for c in cities]


def search_cities(db: Session, q: str, limit: int = 20) -> list[CityOut]:
    """Búsqueda sin tildes; primero las que empiezan por el texto."""
    needle = strip_accents(q.strip())
    cities = list(db.scalars(select(City)))
    if not needle:
        # Sin texto: las capitales y ciudades grandes primero (orden alfabético simple).
        cities.sort(key=lambda c: c.name)
        return [city_out(c) for c in cities[:limit]]
    starts, contains = [], []
    for city in cities:
        name = strip_accents(city.name)
        full = f"{name} {strip_accents(city.department.name)}"
        if name.startswith(needle):
            starts.append(city)
        elif needle in full:
            contains.append(city)
    starts.sort(key=lambda c: (len(c.name), c.name))
    contains.sort(key=lambda c: c.name)
    return [city_out(c) for c in (starts + contains)[:limit]]


def require_city(db: Session, city_id: int) -> City:
    city = db.get(City, city_id)
    if city is None:
        raise ValidationFailed(fields={"city_id": "Elige una ciudad de la lista."})
    return city
