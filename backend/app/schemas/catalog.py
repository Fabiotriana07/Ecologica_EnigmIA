from typing import Any

from pydantic import Field

from app.schemas.common import Schema


class CategoryOut(Schema):
    id: int
    parent_id: int | None
    slug: str
    name: str
    icon: str
    description: str | None
    attribute_schema: dict[str, Any]
    sort_order: int
    children: list["CategoryOut"] = Field(default_factory=list)


class CategoryRef(Schema):
    id: int
    slug: str
    name: str
    icon: str


class CategoryDetail(Schema):
    category: CategoryOut
    breadcrumbs: list[CategoryRef]


class DepartmentOut(Schema):
    id: int
    name: str


class CityOut(Schema):
    id: int
    name: str
    department_id: int
    department: str
