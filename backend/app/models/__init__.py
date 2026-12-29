"""Importa todos los modelos para que queden registrados en Base.metadata."""

from app.models.catalog import Category, City, Department
from app.models.chat import Conversation, Message
from app.models.favorite import Favorite
from app.models.marketing import Banner, NewsletterSubscriber
from app.models.moderation import AuditLog
from app.models.notification import Notification
from app.models.product import Product, ProductImage, ProductView
from app.models.review import Review
from app.models.shop import Address, Order, OrderEvent, OrderItem, Payment, ShippingRate
from app.models.user import RefreshToken, User, UserToken

__all__ = [
    "Address",
    "AuditLog",
    "Banner",
    "Category",
    "City",
    "Conversation",
    "Department",
    "Favorite",
    "Message",
    "NewsletterSubscriber",
    "Notification",
    "Order",
    "OrderEvent",
    "OrderItem",
    "Payment",
    "Product",
    "ProductImage",
    "ProductView",
    "RefreshToken",
    "Review",
    "ShippingRate",
    "User",
    "UserToken",
]
