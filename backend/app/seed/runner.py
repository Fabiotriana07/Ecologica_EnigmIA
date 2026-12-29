"""Orquesta la carga de datos demo. Cada paso es idempotente."""

import shutil
import sqlite3
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import database
from app.core.config import BASE_DIR, settings
from app.core.database import utcnow
from app.core.security import hash_password
from app.models.user import User, UserRole
from app.seed.activity import seed_activity
from app.seed.banners import seed_banners
from app.seed.catalog import load_categories, load_locations
from app.seed.products import seed_products

DEMO_PASSWORD = "Demo1234!"

DEMO_USERS = [
    ("ana@demo.example.com", "Ana María Restrepo", "Ana María"),
    ("carlos@demo.example.com", "Carlos Andrés Pérez", "Carlos"),
    ("lucia@demo.example.com", "Lucía Fernanda Gómez", "Lucía"),
    ("jorge@demo.example.com", "Jorge Iván Martínez", "Jorge"),
    ("valentina@demo.example.com", "Valentina Ríos", "Valentina"),
    ("andres@demo.example.com", "Andrés Felipe Castaño", "Andrés"),
]


def _drop_all_tables(path: Path) -> None:
    """Vacía la BD sin borrar el archivo (cuando está bloqueado por otro proceso)."""
    conn = sqlite3.connect(path)
    try:
        conn.execute("PRAGMA foreign_keys=OFF")
        tables = [
            row[0]
            for row in conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' "
                "AND name NOT LIKE '%_fts_%'"
            )
        ]
        for table in tables:
            conn.execute(f'DROP TABLE IF EXISTS "{table}"')
        conn.commit()
    finally:
        conn.close()


def reset_database() -> None:
    """Deja la BD vacía con todas las migraciones aplicadas.

    Intenta borrar el archivo; si está bloqueado (servidor abierto, OneDrive), revierte las
    migraciones y las vuelve a aplicar.
    """
    url = settings.database_url
    database.engine.dispose()
    cfg = Config(str(BASE_DIR / "alembic.ini"))
    cfg.attributes["configure_logger"] = False
    deleted = True
    if url.startswith("sqlite:///"):
        path = Path(url.removeprefix("sqlite:///"))
        for suffix in ("", "-wal", "-shm"):
            candidate = Path(str(path) + suffix)
            try:
                candidate.unlink(missing_ok=True)
            except PermissionError:
                deleted = False
                break
    if not deleted:
        _drop_all_tables(Path(url.removeprefix("sqlite:///")))
    if settings.media_dir.exists():
        shutil.rmtree(settings.media_dir, ignore_errors=True)
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    command.upgrade(cfg, "head")


def _get_or_create_user(
    db: Session, email: str, full_name: str, display: str, password: str, role: UserRole
) -> tuple[User, bool]:
    user = db.scalar(select(User).where(User.email == email))
    if user:
        return user, False
    user = User(
        email=email,
        password_hash=hash_password(password),
        full_name=full_name,
        display_name=display,
        role=role,
        email_verified_at=utcnow(),
    )
    db.add(user)
    db.flush()
    return user, True


def seed_users(db: Session) -> dict[str, int]:
    created = 0
    if settings.admin_password:
        _, was_created = _get_or_create_user(
            db,
            settings.admin_email.lower(),
            "Equipo Ecológica",
            "Equipo Ecológica",
            settings.admin_password,
            UserRole.admin,
        )
        created += int(was_created)
    for email, full_name, display in DEMO_USERS:
        _, was_created = _get_or_create_user(
            db, email, full_name, display, DEMO_PASSWORD, UserRole.user
        )
        created += int(was_created)
    db.commit()
    return {"usuarios creados": created}


def run(db: Session, many: int = 0) -> dict[str, int]:
    summary: dict[str, int] = {}
    summary["ciudades creadas"] = load_locations(db)
    summary["categorías creadas"] = load_categories(db)
    summary.update(seed_users(db))
    summary.update(seed_products(db, many=many))
    summary.update(seed_activity(db))
    summary.update(seed_banners(db))
    return summary
