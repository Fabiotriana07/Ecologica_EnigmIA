from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]  # carpeta backend/

DEFAULT_SECRET = "cambia-esto-por-un-valor-largo-y-aleatorio"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Ecológica"
    env: Literal["development", "test", "production"] = "development"
    secret_key: str = DEFAULT_SECRET
    database_url: str = "sqlite:///./data/app.db"
    frontend_origin: str = "http://localhost:5173"

    access_token_minutes: int = 15
    refresh_token_days: int = 30
    require_email_verification: bool = True

    email_backend: Literal["console", "smtp"] = "console"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    email_from: str = "no-reply@ecologica.local"

    media_dir: Path = Path("./media")
    max_upload_mb: int = 8
    max_images_per_listing: int = 10
    max_active_listings: int = 30
    listing_expiration_days: int = 60
    offer_expiration_hours: int = 48
    offer_min_ratio: float = 0.5
    review_window_days: int = 30

    currency: str = "COP"
    timezone: str = "America/Bogota"

    run_jobs: bool = True
    rate_limit_enabled: bool = True

    admin_email: str = "admin@ecologica.local"
    admin_password: str = ""

    @field_validator("database_url")
    @classmethod
    def _resolve_sqlite_path(cls, value: str) -> str:
        """Las rutas relativas de SQLite se resuelven contra backend/, no contra el cwd."""
        prefix = "sqlite:///"
        if value.startswith(prefix) and not value.startswith(prefix + "/"):
            raw = value[len(prefix) :]
            if raw and raw != ":memory:" and not Path(raw).is_absolute():
                return prefix + (BASE_DIR / raw).resolve().as_posix()
        return value

    @field_validator("media_dir")
    @classmethod
    def _resolve_media_dir(cls, value: Path) -> Path:
        return value if value.is_absolute() else (BASE_DIR / value).resolve()

    @model_validator(mode="after")
    def _check_production(self) -> "Settings":
        if self.env == "production" and (
            self.secret_key == DEFAULT_SECRET or len(self.secret_key) < 32
        ):
            raise ValueError("SECRET_KEY debe tener al menos 32 caracteres en producción.")
        return self

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def allowed_origins(self) -> list[str]:
        """Origen del frontend; en desarrollo también su gemelo localhost ↔ 127.0.0.1."""
        origin = self.frontend_origin.rstrip("/")
        origins = [origin]
        if not self.is_production:
            if "localhost" in origin:
                origins.append(origin.replace("localhost", "127.0.0.1"))
            elif "127.0.0.1" in origin:
                origins.append(origin.replace("127.0.0.1", "localhost"))
        return origins

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
