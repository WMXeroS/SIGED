from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

JSONBCompat = JSON().with_variant(JSONB(), "postgresql")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Activity(Base):
    __tablename__ = "activities"
    __table_args__ = (
        Index("ix_activities_user_iso_week", "user_id", "iso_year", "iso_week"),
        Index("ix_activities_iso_year_week", "iso_year", "iso_week"),
        Index("ix_activities_priority_record_date", "priority", "record_date"),
        Index("ix_activities_risk_domain_iso_week", "risk_domain", "iso_year", "iso_week"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    # Dominio de riesgo: "Operativo" | "Continuidad" | "Financiero"
    risk_domain: Mapped[str] = mapped_column(String(30), nullable=False, default="Operativo", index=True)

    record_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    iso_year: Mapped[int] = mapped_column(Integer, nullable=False, default=2026, index=True)
    iso_week: Mapped[int] = mapped_column(Integer, nullable=False, default=1, index=True)
    week_label: Mapped[str] = mapped_column(String(8), nullable=False, default="S1")

    origin: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    macro_activity: Mapped[str] = mapped_column(String(300), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="Normal", index=True)
    assigned_hours: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)

    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    actual_delivery: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    is_historical_import: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Campos calculados automáticamente en metrics_engine.py
    weekly_total_hours: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    factor_p: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    delay_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    early_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="En Proceso", index=True)

    penalty_points: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    bonus_points: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    net_points: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    productivity_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    quality_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    timeliness_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    id_base: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    id_final: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    latest_justification: Mapped[Optional[str]] = mapped_column(String(600), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False
    )

    owner = relationship("User", back_populates="activities", foreign_keys=[user_id])
    evaluations = relationship(
        "EvaluationHistory",
        back_populates="activity",
        cascade="all, delete-orphan",
        order_by="EvaluationHistory.created_at.desc()",
    )


class EvaluationHistory(Base):
    __tablename__ = "evaluation_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    activity_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("activities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evaluator_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    evaluator_name: Mapped[str] = mapped_column(String(150), nullable=False)

    quality_score: Mapped[float] = mapped_column(Float, nullable=False)
    timeliness_score: Mapped[float] = mapped_column(Float, nullable=False)
    productivity_score_snapshot: Mapped[float] = mapped_column(Float, nullable=False)
    id_base_snapshot: Mapped[float] = mapped_column(Float, nullable=False)
    bonus_points_snapshot: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    id_final_snapshot: Mapped[float] = mapped_column(Float, nullable=False)
    justification: Mapped[str] = mapped_column(String(600), nullable=False, default="")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    activity = relationship("Activity", back_populates="evaluations")


class ExportHistory(Base):
    __tablename__ = "export_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    exported_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    exported_by_name: Mapped[str] = mapped_column(String(150), nullable=False)
    cutoff_note: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    filename: Mapped[str] = mapped_column(String(200), nullable=False)
    sheets_included: Mapped[List[str]] = mapped_column(JSONBCompat, nullable=False, default=list)
    record_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    filters_snapshot: Mapped[Dict[str, Any]] = mapped_column(JSONBCompat, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
