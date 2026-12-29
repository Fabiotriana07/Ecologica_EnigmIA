"""Contenido comercial de la tienda: banners del inicio y suscriptores del boletín."""

from datetime import datetime

from sqlalchemy import Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base, utcnow
from app.models.base import TimestampMixin
from app.storage.urls import media_url


class Banner(TimestampMixin, Base):
    """Un banner del carrusel del inicio. Solo se muestra activo, con imagen y en sus fechas."""

    __tablename__ = "banners"
    __table_args__ = (Index("ix_banners_active_order", "is_active", "sort_order"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    # El título es también el texto alternativo de la imagen.
    title: Mapped[str] = mapped_column(String(80))
    subtitle: Mapped[str | None] = mapped_column(String(160))
    cta_label: Mapped[str | None] = mapped_column(String(30))
    # Ruta interna ("/ofertas") o enlace https.
    link_url: Mapped[str | None] = mapped_column(String(300))
    # Si es verdadero, el título, el subtítulo y el botón se dibujan sobre la imagen como texto
    # (accesible y fácil de cambiar). Si es falso, la imagen ya trae su propio diseño.
    show_text: Mapped[bool] = mapped_column(default=True)
    image_key: Mapped[str | None] = mapped_column(String(255))
    image_width: Mapped[int | None]
    image_height: Mapped[int | None]
    sort_order: Mapped[int] = mapped_column(default=0)
    is_active: Mapped[bool] = mapped_column(default=False)
    starts_at: Mapped[datetime | None]
    ends_at: Mapped[datetime | None]

    def image_url(self, size: str) -> str | None:
        return media_url(self.image_key, size)


class NewsletterSubscriber(Base):
    """Correo que aceptó recibir ofertas. Se exporta a la herramienta de correo de la tienda."""

    __tablename__ = "newsletter_subscribers"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    source: Mapped[str] = mapped_column(String(30), default="footer")
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    # Fecha de la última aceptación (se renueva si la persona se vuelve a suscribir).
    consent_at: Mapped[datetime] = mapped_column(default=utcnow)
