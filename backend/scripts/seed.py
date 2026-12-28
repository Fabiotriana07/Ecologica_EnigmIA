"""Datos de demostración (solo desarrollo).

Uso:
    python -m scripts.seed            # idempotente: crea lo que falte
    python -m scripts.seed --reset    # borra la BD y la recrea con migraciones
    python -m scripts.seed --many 5000
"""

import argparse
import sys

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.seed import runner


def main() -> int:
    parser = argparse.ArgumentParser(description="Carga datos de demostración.")
    parser.add_argument("--reset", action="store_true", help="Borra y recrea la base de datos.")
    parser.add_argument("--many", type=int, default=0, help="Publicaciones aleatorias extra.")
    args = parser.parse_args()

    if settings.is_production:
        print("El seed está bloqueado en producción.", file=sys.stderr)
        return 1

    if args.reset:
        runner.reset_database()

    db: Session = SessionLocal()
    try:
        summary = runner.run(db, many=args.many)
    finally:
        db.close()
    for key, value in summary.items():
        print(f"  {key}: {value}")
    print("Listo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
