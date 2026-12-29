"""Copia de seguridad de la base de datos y de las fotos.

Usa la API de backup de sqlite3, que copia una base en uso de forma consistente (con WAL
incluido), y empaqueta la carpeta de medios en un .zip. Pensado para correr a diario con el
Programador de tareas de Windows o cron.

Uso:
    python -m scripts.backup                       # a ./backups
    python -m scripts.backup --dest D:/copias --keep 14
    python -m scripts.backup --no-media
"""

import argparse
import shutil
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

from app.core.config import BASE_DIR, settings


def sqlite_path() -> Path:
    url = settings.database_url
    if not url.startswith("sqlite:///"):
        raise SystemExit("Este script solo sabe respaldar bases SQLite.")
    return Path(url.removeprefix("sqlite:///"))


def backup_database(source: Path, target: Path) -> None:
    src = sqlite3.connect(f"file:{source.as_posix()}?mode=ro", uri=True)
    dst = sqlite3.connect(target)
    try:
        with dst:
            src.backup(dst)
        # Comprobación rápida de que la copia abre y está sana.
        result = dst.execute("PRAGMA integrity_check").fetchone()
        if not result or result[0] != "ok":
            raise SystemExit(f"La copia no pasó integrity_check: {result}")
    finally:
        dst.close()
        src.close()


def prune(dest: Path, keep: int) -> list[Path]:
    """Borra las copias más viejas y deja las `keep` más recientes."""
    runs = sorted((p for p in dest.iterdir() if p.is_dir() and p.name[:2] == "20"), reverse=True)
    removed = runs[keep:]
    for old in removed:
        shutil.rmtree(old, ignore_errors=True)
    return removed


def main() -> int:
    parser = argparse.ArgumentParser(description="Respalda la base de datos y las fotos.")
    parser.add_argument("--dest", type=Path, default=BASE_DIR / "backups", help="Carpeta destino.")
    parser.add_argument("--keep", type=int, default=7, help="Copias a conservar (por defecto 7).")
    parser.add_argument("--no-media", action="store_true", help="No incluir la carpeta de fotos.")
    args = parser.parse_args()

    source = sqlite_path()
    if not source.exists():
        print(f"No existe la base de datos {source}", file=sys.stderr)
        return 1

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    run_dir = args.dest / stamp
    run_dir.mkdir(parents=True, exist_ok=False)

    db_target = run_dir / source.name
    backup_database(source, db_target)
    print(f"  base de datos: {db_target} ({db_target.stat().st_size / 1_048_576:.1f} MB)")

    media = settings.media_dir
    if not args.no_media and media.exists():
        archive = shutil.make_archive(str(run_dir / "media"), "zip", root_dir=media)
        size = Path(archive).stat().st_size / 1_048_576
        print(f"  fotos: {archive} ({size:.1f} MB)")

    for old in prune(args.dest, max(1, args.keep)):
        print(f"  borrada copia vieja: {old.name}")
    print("Listo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
