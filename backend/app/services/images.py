"""Validación y procesamiento de imágenes subidas (ESPECIFICACION.md §8)."""

import uuid
import warnings
from dataclasses import dataclass
from io import BytesIO
from typing import BinaryIO

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.errors import FileTooLarge, UploadInvalid
from app.storage.local import get_storage

MAX_PIXELS = 40_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}  # MPO: JPEG de algunas cámaras/celulares

LISTING_SIZES: dict[str, tuple[int, int]] = {"sm": (400, 75), "md": (800, 80), "lg": (1600, 82)}
AVATAR_SIZES: dict[str, tuple[int, int]] = {"sm": (96, 80), "lg": (256, 82)}
# Banners: ancho máximo por variante (se conserva la proporción que subió la tienda).
BANNER_SIZES: dict[str, tuple[int, int]] = {"md": (960, 80), "lg": (1920, 82)}
BANNER_MIN_WIDTH = 960

Image.MAX_IMAGE_PIXELS = MAX_PIXELS


@dataclass
class StoredImage:
    key: str
    width: int
    height: int


def read_limited(stream: BinaryIO, max_bytes: int | None = None) -> bytes:
    """Lee el archivo por partes y corta si supera el límite."""
    limit = max_bytes or settings.max_upload_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = stream.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise FileTooLarge(f"Cada foto puede pesar máximo {settings.max_upload_mb} MB.")
        chunks.append(chunk)
    if total == 0:
        raise UploadInvalid("El archivo está vacío.")
    return b"".join(chunks)


def open_image(data: bytes) -> Image.Image:
    """Valida por contenido (no por extensión) y devuelve la imagen orientada, en RGB."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as probe:
                fmt = probe.format
                width, height = probe.size
                probe.verify()
    except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise UploadInvalid("La foto es demasiado grande (máximo 40 megapíxeles).") from exc
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as exc:
        raise UploadInvalid() from exc
    if fmt not in ALLOWED_FORMATS:
        raise UploadInvalid()
    if width * height > MAX_PIXELS:
        raise UploadInvalid("La foto es demasiado grande (máximo 40 megapíxeles).")

    try:
        opened = Image.open(BytesIO(data))
        opened.load()
        img: Image.Image = ImageOps.exif_transpose(opened)
    except (OSError, SyntaxError, ValueError) as exc:
        raise UploadInvalid() from exc

    if img.mode in ("RGBA", "LA", "P"):
        rgba = img.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.split()[-1])
        img = background
    elif img.mode != "RGB":
        img = img.convert("RGB")
    return img


def _encode_webp(img: Image.Image, quality: int) -> bytes:
    out = BytesIO()
    # Sin exif ni icc: no se filtran metadatos (GPS, modelo del celular…).
    img.save(out, format="WEBP", quality=quality, method=4)
    return out.getvalue()


def store_product_image(product_id: int, data: bytes) -> StoredImage:
    img = open_image(data)
    key = f"products/{product_id}/{uuid.uuid4().hex}"
    storage = get_storage()
    largest: tuple[int, int] = img.size
    for size, (max_side, quality) in LISTING_SIZES.items():
        variant = img.copy()
        variant.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        storage.save(f"{key}_{size}.webp", _encode_webp(variant, quality))
        if size == "lg":
            largest = variant.size
    return StoredImage(key=key, width=largest[0], height=largest[1])


def store_avatar(user_id: int, data: bytes) -> str:
    img = open_image(data)
    key = f"avatars/{user_id}/{uuid.uuid4().hex}"
    storage = get_storage()
    for size, (side, quality) in AVATAR_SIZES.items():
        square = ImageOps.fit(img, (side, side), Image.Resampling.LANCZOS)
        storage.save(f"{key}_{size}.webp", _encode_webp(square, quality))
    return key


def store_banner_image(banner_id: int, data: bytes) -> StoredImage:
    img = open_image(data)
    if img.width < BANNER_MIN_WIDTH or img.width < img.height:
        raise UploadInvalid(
            f"El banner debe ser horizontal y medir al menos {BANNER_MIN_WIDTH} px de ancho "
            "(recomendado: 1920 × 640 px)."
        )
    key = f"banners/{banner_id}/{uuid.uuid4().hex}"
    storage = get_storage()
    largest: tuple[int, int] = img.size
    for size, (max_width, quality) in BANNER_SIZES.items():
        variant = img.copy()
        if variant.width > max_width:
            ratio = max_width / variant.width
            variant = variant.resize(
                (max_width, round(variant.height * ratio)), Image.Resampling.LANCZOS
            )
        storage.save(f"{key}_{size}.webp", _encode_webp(variant, quality))
        if size == "lg":
            largest = variant.size
    return StoredImage(key=key, width=largest[0], height=largest[1])


def delete_image(key: str | None) -> None:
    if key:
        get_storage().delete_prefix(key)
