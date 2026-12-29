from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.rate_limit import limiter
from app.schemas.marketing import BannerOut, NewsletterIn, NewsletterOut
from app.services import marketing as marketing_service

router = APIRouter(tags=["tienda"])


@router.get("/banners", response_model=list[BannerOut], summary="Banners del inicio")
def banners(response: Response, db: Session = Depends(get_db)) -> list[BannerOut]:
    response.headers["Cache-Control"] = "public, max-age=60"
    return marketing_service.live_banners(db)


@router.post("/newsletter", response_model=NewsletterOut, summary="Suscribirse al boletín")
@limiter.limit("5/minute;30/day")
def newsletter(
    request: Request, data: NewsletterIn, db: Session = Depends(get_db)
) -> NewsletterOut:
    marketing_service.subscribe(db, str(data.email), data.source)
    # Mismo mensaje si ya estaba suscrito: no revela qué correos existen.
    return NewsletterOut(message="¡Listo! Te enviaremos ofertas y novedades a tu correo.")
