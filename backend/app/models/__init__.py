"""Importa todos los modelos para que queden registrados en Base.metadata."""

from app.models.catalog import Category, City, Department
from app.models.favorite import Favorite
from app.models.listing import Listing, ListingImage, ListingView
from app.models.user import RefreshToken, User, UserToken

__all__ = [
    "Category",
    "City",
    "Department",
    "Favorite",
    "Listing",
    "ListingImage",
    "ListingView",
    "RefreshToken",
    "User",
    "UserToken",
]
