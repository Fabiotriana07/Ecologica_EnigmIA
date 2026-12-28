"""Ficha técnica por categoría: esquema (attribute_schema) y validación de valores."""

import math
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

FieldType = Literal["text", "number", "select", "boolean"]


class AttributeField(BaseModel):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{1,39}$")
    label: str = Field(min_length=1, max_length=60)
    type: FieldType
    required: bool = False
    filterable: bool = False
    unit: str | None = Field(default=None, max_length=20)
    min: float | None = None
    max: float | None = None
    integer: bool = False
    options: list[str] | None = None
    max_length: int | None = Field(default=None, ge=1, le=200)
    help: str | None = Field(default=None, max_length=120)

    @field_validator("options")
    @classmethod
    def _clean_options(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned = [o.strip() for o in value if o and o.strip()]
        if len(set(cleaned)) != len(cleaned):
            raise ValueError("Las opciones no se pueden repetir.")
        return cleaned

    @model_validator(mode="after")
    def _check_type_config(self) -> "AttributeField":
        if self.type == "select" and not self.options:
            raise ValueError(f"El campo «{self.key}» es de selección y necesita opciones.")
        if self.type != "select" and self.options:
            raise ValueError(f"Solo los campos de selección llevan opciones («{self.key}»).")
        if self.min is not None and self.max is not None and self.min > self.max:
            raise ValueError(f"En «{self.key}» el mínimo no puede ser mayor que el máximo.")
        return self


class AttributeSchema(BaseModel):
    fields: list[AttributeField] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def _unique_keys(self) -> "AttributeSchema":
        keys = [f.key for f in self.fields]
        if len(set(keys)) != len(keys):
            raise ValueError("Cada característica debe tener una clave única.")
        return self

    def field(self, key: str) -> AttributeField | None:
        return next((f for f in self.fields if f.key == key), None)

    @property
    def filterable(self) -> list[AttributeField]:
        return [f for f in self.fields if f.filterable]


def parse_schema(raw: dict[str, Any] | None) -> AttributeSchema:
    return AttributeSchema.model_validate(raw or {"fields": []})


def _fmt(value: float) -> str:
    return str(int(value)) if float(value).is_integer() else str(value)


def _coerce_number(field: AttributeField, value: Any) -> tuple[float | int | None, str | None]:
    if isinstance(value, bool):
        return None, "Debe ser un número."
    if isinstance(value, str):
        text = value.strip().replace(",", ".")
        try:
            value = float(text)
        except ValueError:
            return None, "Debe ser un número."
    if not isinstance(value, int | float) or math.isnan(value) or math.isinf(value):
        return None, "Debe ser un número."
    number: float | int = value
    if field.integer:
        if not float(number).is_integer():
            return None, "Debe ser un número entero."
        number = int(number)
    if field.min is not None and number < field.min:
        return None, f"Debe ser mayor o igual a {_fmt(field.min)}."
    if field.max is not None and number > field.max:
        return None, f"Debe ser menor o igual a {_fmt(field.max)}."
    return number, None


def validate_attributes(
    schema: AttributeSchema, values: dict[str, Any] | None, *, partial: bool
) -> tuple[dict[str, Any], dict[str, str]]:
    """Valida y limpia los atributos. Devuelve (valores_limpios, errores con clave attributes.x).

    Con partial=True (borradores) no se exigen los obligatorios.
    """
    values = values or {}
    cleaned: dict[str, Any] = {}
    errors: dict[str, str] = {}

    for key in values:
        if schema.field(key) is None:
            errors[f"attributes.{key}"] = "Esta característica no aplica para la categoría."

    for field in schema.fields:
        raw = values.get(field.key)
        error_key = f"attributes.{field.key}"
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            if field.required and not partial:
                errors[error_key] = "Este campo es obligatorio."
            continue

        if field.type == "number":
            number, err = _coerce_number(field, raw)
            if err:
                errors[error_key] = err
            else:
                cleaned[field.key] = number
        elif field.type == "boolean":
            if isinstance(raw, bool):
                cleaned[field.key] = raw
            elif isinstance(raw, str) and raw.lower() in {"true", "false"}:
                cleaned[field.key] = raw.lower() == "true"
            else:
                errors[error_key] = "Debe ser sí o no."
        elif field.type == "select":
            if isinstance(raw, str) and field.options and raw.strip() in field.options:
                cleaned[field.key] = raw.strip()
            else:
                errors[error_key] = "Elige una opción de la lista."
        else:  # text
            if not isinstance(raw, str | int | float) or isinstance(raw, bool):
                errors[error_key] = "Debe ser un texto."
                continue
            text = " ".join(str(raw).split())
            limit = field.max_length or 80
            if len(text) > limit:
                errors[error_key] = f"Debe tener máximo {limit} caracteres."
            else:
                cleaned[field.key] = text

    return cleaned, errors


def display_value(field: AttributeField, value: Any) -> str:
    if field.type == "boolean":
        return "Sí" if value else "No"
    if field.type == "number":
        number = _fmt(float(value))
        if abs(float(value)) >= 1000 and float(value).is_integer():
            number = f"{int(value):,}".replace(",", ".")
        return f"{number} {field.unit}".strip() if field.unit else number
    return str(value)


def resolved_attributes(schema: AttributeSchema, values: dict[str, Any]) -> list[dict[str, Any]]:
    """Lista ordenada según el esquema, con etiqueta y valor para mostrar."""
    out = []
    for field in schema.fields:
        if field.key in values and values[field.key] is not None:
            value = values[field.key]
            out.append(
                {
                    "key": field.key,
                    "label": field.label,
                    "value": value,
                    "display": display_value(field, value),
                }
            )
    return out
