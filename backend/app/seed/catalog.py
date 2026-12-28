"""Carga idempotente de ubicaciones de Colombia y del catálogo de categorías."""

import json
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.catalog import Category, City, Department
from app.services.attributes import AttributeSchema

DATA_DIR = Path(__file__).parent / "data"


def load_locations(db: Session) -> int:
    data: dict[str, list[str]] = json.loads((DATA_DIR / "colombia.json").read_text("utf-8"))
    created = 0
    departments = {d.name: d for d in db.scalars(select(Department))}
    existing = {(c.department_id, c.name) for c in db.scalars(select(City))}
    for dep_name, cities in data.items():
        dep = departments.get(dep_name)
        if dep is None:
            dep = Department(name=dep_name)
            db.add(dep)
            db.flush()
        for city_name in cities:
            if (dep.id, city_name) not in existing:
                db.add(City(department_id=dep.id, name=city_name))
                created += 1
    db.commit()
    return created


def load_categories(db: Session) -> int:
    data: list[dict[str, Any]] = json.loads((DATA_DIR / "categories.json").read_text("utf-8"))
    by_slug = {c.slug: c for c in db.scalars(select(Category))}
    created = 0
    for group_order, group in enumerate(data):
        parent = by_slug.get(group["slug"])
        if parent is None:
            parent = Category(slug=group["slug"])
            db.add(parent)
            created += 1
        parent.name = group["name"]
        parent.icon = group["icon"]
        parent.description = group.get("description")
        parent.sort_order = group_order
        parent.attribute_schema = {"fields": []}
        parent.is_active = True
        db.flush()
        for child_order, child in enumerate(group["children"]):
            schema = AttributeSchema.model_validate({"fields": child.get("fields", [])})
            leaf = by_slug.get(child["slug"])
            if leaf is None:
                leaf = Category(slug=child["slug"])
                db.add(leaf)
                created += 1
            leaf.parent_id = parent.id
            leaf.name = child["name"]
            leaf.icon = child["icon"]
            leaf.description = child.get("description")
            leaf.avg_weight_kg = child.get("avg_weight_kg")
            leaf.sort_order = child_order
            leaf.attribute_schema = schema.model_dump(exclude_none=True)
            leaf.is_active = True
    db.commit()
    return created
