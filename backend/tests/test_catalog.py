import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.services.attributes import AttributeSchema, parse_schema, validate_attributes


def test_category_tree(client: TestClient) -> None:
    res = client.get("/api/v1/categories")
    assert res.status_code == 200
    tree = res.json()
    assert len(tree) == 11
    tv = next(g for g in tree if g["slug"] == "televisores-y-video")
    assert [c["slug"] for c in tv["children"]] == ["televisores", "proyectores"]
    tv_leaf = tv["children"][0]
    keys = [f["key"] for f in tv_leaf["attribute_schema"]["fields"]]
    assert keys[0] == "screen_size_in"


def test_category_detail_with_breadcrumbs(client: TestClient) -> None:
    res = client.get("/api/v1/categories/lavadoras")
    assert res.status_code == 200
    body = res.json()
    assert [b["slug"] for b in body["breadcrumbs"]] == ["lavado-y-secado", "lavadoras"]
    assert client.get("/api/v1/categories/no-existe").status_code == 404


@pytest.mark.parametrize(
    ("q", "expected"),
    [("bogota", "Bogotá"), ("medel", "Medellín"), ("ITAGUI", "Itagüí"), ("cucuta", "Cúcuta")],
)
def test_city_search_without_accents(client: TestClient, q: str, expected: str) -> None:
    res = client.get("/api/v1/locations/cities", params={"q": q})
    assert res.status_code == 200
    assert res.json()[0]["name"] == expected


def test_departments_and_cities(client: TestClient) -> None:
    deps = client.get("/api/v1/locations/departments").json()
    assert len(deps) == 33
    antioquia = next(d for d in deps if d["name"] == "Antioquia")
    cities = client.get(f"/api/v1/locations/departments/{antioquia['id']}/cities").json()
    assert "Medellín" in [c["name"] for c in cities]
    assert all(c["department"] == "Antioquia" for c in cities)


def test_attribute_schema_rules() -> None:
    with pytest.raises(ValidationError):
        AttributeSchema.model_validate({"fields": [{"key": "x1", "label": "X", "type": "select"}]})
    with pytest.raises(ValidationError):
        AttributeSchema.model_validate(
            {
                "fields": [
                    {"key": "aa", "label": "A", "type": "boolean"},
                    {"key": "aa", "label": "B", "type": "boolean"},
                ]
            }
        )
    with pytest.raises(ValidationError):
        AttributeSchema.model_validate(
            {"fields": [{"key": "Mal Clave", "label": "A", "type": "text"}]}
        )


def test_validate_attributes_coerces_values() -> None:
    schema = parse_schema(
        {
            "fields": [
                {"key": "kg", "label": "Kg", "type": "number", "min": 1, "max": 30},
                {"key": "litros", "label": "L", "type": "number", "integer": True},
                {"key": "wifi", "label": "Wifi", "type": "boolean", "required": True},
                {"key": "nota", "label": "Nota", "type": "text", "max_length": 5},
            ]
        }
    )
    cleaned, errors = validate_attributes(
        schema, {"kg": "12,5", "litros": 300.0, "wifi": "true"}, partial=False
    )
    assert errors == {}
    assert cleaned == {"kg": 12.5, "litros": 300, "wifi": True}

    _, errors = validate_attributes(schema, {"litros": 2.5, "nota": "muy largo"}, partial=False)
    assert errors == {
        "attributes.litros": "Debe ser un número entero.",
        "attributes.wifi": "Este campo es obligatorio.",
        "attributes.nota": "Debe tener máximo 5 caracteres.",
    }
    _, errors = validate_attributes(schema, {}, partial=True)
    assert errors == {}
