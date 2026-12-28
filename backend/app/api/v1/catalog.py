from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import NotFound
from app.models.catalog import City
from app.schemas.catalog import CategoryDetail, CategoryOut, CityOut, DepartmentOut
from app.services import catalog as catalog_service

router = APIRouter(tags=["catálogo"])

CACHE = "public, max-age=300"


@router.get("/categories", response_model=list[CategoryOut], summary="Árbol de categorías")
def categories(response: Response, db: Session = Depends(get_db)) -> list[CategoryOut]:
    response.headers["Cache-Control"] = CACHE
    return catalog_service.category_tree(db)


@router.get("/categories/{slug}", response_model=CategoryDetail, summary="Una categoría")
def category(slug: str, db: Session = Depends(get_db)) -> CategoryDetail:
    cat = catalog_service.get_category_by_slug(db, slug)
    return CategoryDetail(
        category=catalog_service.category_out(cat),
        breadcrumbs=catalog_service.breadcrumbs(cat),
    )


@router.get("/locations/departments", response_model=list[DepartmentOut], summary="Departamentos")
def departments(response: Response, db: Session = Depends(get_db)) -> list[DepartmentOut]:
    response.headers["Cache-Control"] = CACHE
    return [DepartmentOut.model_validate(d) for d in catalog_service.list_departments(db)]


@router.get(
    "/locations/departments/{department_id}/cities",
    response_model=list[CityOut],
    summary="Ciudades de un departamento",
)
def department_cities(department_id: int, db: Session = Depends(get_db)) -> list[CityOut]:
    return catalog_service.list_cities(db, department_id)


@router.get("/locations/cities/{city_id}", response_model=CityOut, summary="Una ciudad")
def city(city_id: int, db: Session = Depends(get_db)) -> CityOut:
    found = db.get(City, city_id)
    if found is None:
        raise NotFound("No encontramos esa ciudad.")
    return catalog_service.city_out(found)


@router.get("/locations/cities", response_model=list[CityOut], summary="Buscar ciudades")
def cities(q: str = Query("", max_length=60), db: Session = Depends(get_db)) -> list[CityOut]:
    return catalog_service.search_cities(db, q)
