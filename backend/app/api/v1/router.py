from fastapi import APIRouter

from app.api.v1 import (
    admin,
    auth,
    browse,
    catalog,
    conversations,
    favorites,
    health,
    listings,
    notifications,
    profiles,
    reports,
    sales,
    users,
)
from app.core.config import settings

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
# /users/me debe registrarse antes que /users/{user_id}
api_router.include_router(users.router)
api_router.include_router(profiles.router)
api_router.include_router(catalog.router)
api_router.include_router(browse.router)
api_router.include_router(listings.router)
api_router.include_router(favorites.router)
api_router.include_router(conversations.router)
api_router.include_router(notifications.router)
api_router.include_router(sales.router)
api_router.include_router(reports.router)
api_router.include_router(admin.router)

if settings.env == "test":
    from app.api.v1 import testing

    api_router.include_router(testing.router)
