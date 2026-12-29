from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    catalog,
    conversations,
    favorites,
    health,
    marketing,
    notifications,
    payments,
    products,
    shop,
    users,
)
from app.core.config import settings

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(catalog.router)
api_router.include_router(products.router)
api_router.include_router(marketing.router)
api_router.include_router(favorites.router)
api_router.include_router(shop.router)
api_router.include_router(payments.router)
api_router.include_router(conversations.router)
api_router.include_router(notifications.router)
api_router.include_router(admin.router)

if settings.env == "test":
    from app.api.v1 import testing

    api_router.include_router(testing.router)
