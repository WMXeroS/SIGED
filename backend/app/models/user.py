from datetime import datetime, timezone
from typing import Dict

from sqlalchemy import Boolean, DateTime, Float, Integer, JSON, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

JSONBCompat = JSON().with_variant(JSONB(), "postgresql")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    profile: Mapped[str] = mapped_column(String(32), nullable=False, default="gestor", index=True)
    role_name: Mapped[str] = mapped_column(String(80), nullable=False, default="Analista 1")
    team_name: Mapped[str] = mapped_column(String(80), nullable=False, default="Operativo")
    weekly_goal_hours: Mapped[float] = mapped_column(Float, nullable=False, default=40.0)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_staff_only: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    permissions: Mapped[Dict[str, bool]] = mapped_column(JSONBCompat, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )
    risk_domain: Mapped[str] = mapped_column(String(30), nullable=False, default="Operativo", index=True)

    activities = relationship(
        "Activity",
        back_populates="owner",
        foreign_keys="Activity.user_id",
        cascade="all, delete-orphan",
    )
