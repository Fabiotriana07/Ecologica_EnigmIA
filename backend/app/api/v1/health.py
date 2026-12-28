from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter(tags=["sistema"])


class HealthOut(BaseModel):
    status: str
    db: str


@router.get("/health", response_model=HealthOut, summary="Estado del servicio")
def health(db: Session = Depends(get_db)) -> HealthOut:
    try:
        db.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"
    return HealthOut(status="ok" if db_status == "ok" else "degraded", db=db_status)
