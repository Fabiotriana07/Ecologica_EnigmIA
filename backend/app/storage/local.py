"""Almacenamiento de archivos en disco local (media/). Interfaz pensada para poder cambiar a S3."""

import os
import tempfile
from pathlib import Path
from typing import Protocol

from app.core.config import settings


class Storage(Protocol):
    def save(self, name: str, data: bytes) -> None: ...
    def delete_prefix(self, key: str) -> None: ...
    def exists(self, name: str) -> bool: ...


class LocalStorage:
    def __init__(self, root: Path) -> None:
        self.root = root

    def _path(self, name: str) -> Path:
        path = (self.root / name).resolve()
        # Nunca escribir fuera de la carpeta raíz.
        if self.root.resolve() not in path.parents:
            raise ValueError("Ruta de archivo no permitida.")
        return path

    def save(self, name: str, data: bytes) -> None:
        path = self._path(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as fh:
                fh.write(data)
            os.replace(tmp, path)
        except Exception:
            Path(tmp).unlink(missing_ok=True)
            raise

    def delete_prefix(self, key: str) -> None:
        """Borra todas las variantes de una imagen: <key>_<size>.webp"""
        base = self._path(key)
        if not base.parent.exists():
            return
        for candidate in base.parent.glob(f"{base.name}_*"):
            candidate.unlink(missing_ok=True)

    def exists(self, name: str) -> bool:
        return self._path(name).exists()


def get_storage() -> LocalStorage:
    return LocalStorage(settings.media_dir)
