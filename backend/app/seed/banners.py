"""Banners de demostración para el carrusel del inicio."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.marketing import Banner
from app.seed.images import render_banner
from app.services import marketing

BANNERS = [
    {
        "theme": "offers",
        "title": "Ofertas de temporada",
        "subtitle": "Lavadoras, neveras y televisores revisados, con garantía y descuento.",
        "cta_label": "Ver ofertas",
        "link_url": "/ofertas",
    },
    {
        "theme": "fridges",
        "title": "Neveras probadas en nuestro taller",
        "subtitle": "Te la llevamos a la casa y te acompañamos con garantía.",
        "cta_label": "Ver neveras",
        "link_url": "/categoria/refrigeracion",
    },
    {
        "theme": "payments",
        "title": "Paga con tarjeta, PSE o Nequi",
        "subtitle": "Pago seguro con Wompi y envío a domicilio en 12 ciudades.",
        "cta_label": "Cómo comprar",
        "link_url": "/ayuda/como-comprar",
    },
]


def seed_banners(db: Session) -> dict[str, int]:
    if db.scalar(select(func.count()).select_from(Banner)):
        return {"banners creados": 0}
    for order, spec in enumerate(BANNERS):
        banner = Banner(
            title=spec["title"],
            subtitle=spec["subtitle"],
            cta_label=spec["cta_label"],
            link_url=spec["link_url"],
            show_text=True,
            sort_order=order,
            is_active=True,
        )
        db.add(banner)
        db.flush()
        marketing.store_seed_image(db, banner, render_banner(spec["theme"]))
    db.commit()
    return {"banners creados": len(BANNERS)}
