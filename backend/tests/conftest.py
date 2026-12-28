"""Fixtures de pruebas.

Se crea una BD plantilla una sola vez aplicando las migraciones reales (así también se prueban)
y cada prueba trabaja sobre una copia en su propio directorio temporal.
"""

import os
import shutil
import sqlite3
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="ecologica-tests-"))
os.environ.update(
    {
        "ENV": "test",
        "DATABASE_URL": f"sqlite:///{(_TMP / 'bootstrap.db').as_posix()}",
        "MEDIA_DIR": str(_TMP / "media"),
        "RATE_LIMIT_ENABLED": "false",
        "RUN_JOBS": "false",
        "REQUIRE_EMAIL_VERIFICATION": "true",
        "SECRET_KEY": "clave-de-pruebas-suficientemente-larga-1234567890",
        "EMAIL_BACKEND": "console",
        "FRONTEND_ORIGIN": "http://localhost:5173",
    }
)

from collections.abc import Iterator  # noqa: E402

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core import database  # noqa: E402
from app.main import app  # noqa: E402
from app.seed.catalog import load_categories, load_locations  # noqa: E402

BACKEND_DIR = Path(__file__).resolve().parents[1]

pytest_plugins = ["tests.factories"]


@pytest.fixture(scope="session")
def template_db() -> Path:
    path = _TMP / "template.db"
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{path.as_posix()}")
    cfg.attributes["configure_logger"] = False
    command.upgrade(cfg, "head")
    # Catálogo y ubicaciones reales en la plantilla (las pruebas los usan).
    engine = database.create_db_engine(f"sqlite:///{path.as_posix()}")
    with Session(engine) as session:
        load_locations(session)
        load_categories(session)
    engine.dispose()
    # Deja la plantilla en un solo archivo (sin -wal) para poder copiarla.
    conn = sqlite3.connect(path)
    conn.execute("PRAGMA journal_mode=DELETE")
    conn.close()
    return path


@pytest.fixture
def db_url(template_db: Path, tmp_path: Path) -> Iterator[str]:
    target = tmp_path / "test.db"
    shutil.copyfile(template_db, target)
    url = f"sqlite:///{target.as_posix()}"
    database.init_engine(url)
    yield url
    database.engine.dispose()


@pytest.fixture
def db(db_url: str) -> Iterator[Session]:
    session = database.SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db_url: str) -> Iterator[TestClient]:
    with TestClient(app, base_url="http://testserver") as c:
        yield c


@pytest.fixture(scope="session", autouse=True)
def _cleanup_tmp() -> Iterator[None]:
    yield
    shutil.rmtree(_TMP, ignore_errors=True)
