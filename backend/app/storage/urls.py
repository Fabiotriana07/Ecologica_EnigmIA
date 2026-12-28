def media_url(key: str | None, size: str) -> str | None:
    """Ruta pública de una variante de imagen: /media/<key>_<size>.webp"""
    if not key:
        return None
    return f"/media/{key}_{size}.webp"
