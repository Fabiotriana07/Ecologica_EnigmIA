from typing import Any

from sqlalchemy import JSON, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)

    cities: Mapped[list["City"]] = relationship(back_populates="department", order_by="City.name")


class City(Base):
    __tablename__ = "cities"
    __table_args__ = (
        UniqueConstraint("department_id", "name", name="uq_cities_department_name"),
        Index("ix_cities_name", "name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    department_id: Mapped[int] = mapped_column(ForeignKey("departments.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(80))

    department: Mapped[Department] = relationship(back_populates="cities", lazy="joined")


class Category(TimestampMixin, Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="RESTRICT"))
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    icon: Mapped[str] = mapped_column(String(40), default="package")
    description: Mapped[str | None] = mapped_column(String(300))
    attribute_schema: Mapped[dict[str, Any]] = mapped_column(JSON, default=lambda: {"fields": []})
    avg_weight_kg: Mapped[float | None]
    sort_order: Mapped[int] = mapped_column(default=0)
    is_active: Mapped[bool] = mapped_column(default=True)

    parent: Mapped["Category | None"] = relationship(
        remote_side="Category.id", back_populates="children"
    )
    children: Mapped[list["Category"]] = relationship(
        back_populates="parent", order_by="Category.sort_order"
    )

    @property
    def is_leaf(self) -> bool:
        return self.parent_id is not None
