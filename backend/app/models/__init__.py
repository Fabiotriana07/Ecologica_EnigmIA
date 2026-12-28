"""Importa todos los modelos para que queden registrados en Base.metadata."""

from app.models.catalog import Category, City, Department
from app.models.chat import Conversation, Message, Offer
from app.models.favorite import Favorite
from app.models.listing import Listing, ListingImage, ListingView
from app.models.moderation import AuditLog, Report
from app.models.notification import Notification
from app.models.sale import Review, Sale
from app.models.user import RefreshToken, User, UserToken

__all__ = [
    "AuditLog",
    "Category",
    "City",
    "Conversation",
    "Department",
    "Favorite",
    "Listing",
    "ListingImage",
    "ListingView",
    "Message",
    "Notification",
    "Offer",
    "RefreshToken",
    "Report",
    "Review",
    "Sale",
    "User",
    "UserToken",
]
