import re
import unicodedata
from typing import Annotated

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field


class Schema(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int
    pages: int


def _collapse_spaces(value: object) -> object:
    if isinstance(value, str):
        # Normaliza Unicode y colapsa espacios repetidos dentro de una línea.
        value = unicodedata.normalize("NFC", value)
        lines = [re.sub(r"[ \t]+", " ", line).strip() for line in value.splitlines()]
        # Máximo dos saltos de línea seguidos
        text = "\n".join(lines)
        return re.sub(r"\n{3,}", "\n\n", text).strip()
    return value


CleanText = Annotated[str, BeforeValidator(_collapse_spaces)]


def _password_policy(value: str) -> str:
    if not re.search(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]", value) or not re.search(r"\d", value):
        raise ValueError("Debe incluir al menos una letra y un número.")
    return value


Password = Annotated[str, Field(min_length=8, max_length=128), AfterValidator(_password_policy)]


def normalize_phone(value: str | None) -> str | None:
    """Acepta celulares colombianos en varios formatos y devuelve E.164 (+573001234567)."""
    if value is None:
        return None
    raw = value.strip()
    if not raw:
        return None
    digits = re.sub(r"\D", "", raw)
    if len(digits) == 10 and digits.startswith("3"):
        return f"+57{digits}"
    if len(digits) == 12 and digits.startswith("57") and digits[2] == "3":
        return f"+{digits}"
    if raw.startswith("+") and 8 <= len(digits) <= 15:
        return f"+{digits}"
    raise ValueError("Ingresa un número de celular válido, por ejemplo 300 123 4567.")


Phone = Annotated[str | None, AfterValidator(normalize_phone)]
