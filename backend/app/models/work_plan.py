"""
Módulo "Plan de Trabajo 2026" — completamente independiente de la bitácora semanal (`activities`).

Mapea exactamente las 5 tablas `work_plan_*` en PostgreSQL sin campos inferidos.
"""
from datetime import date, datetime
from typing import List, Optional

from sqlalchemy import (
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

PLAN_TYPES = ("plan_trabajo", "levantamiento", "plan_accion")
ASSIGNMENT_TYPES = ("responsable", "coordinador", "subdireccion", "responsable_corte")


def _now() -> datetime:
    return datetime.now()


class WorkPlanCategory(Base):
    __tablename__ = "work_plan_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    parent_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("work_plan_categories.id", ondelete="SET NULL"), nullable=True, index=True
    )
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, default=_now, server_default=func.current_timestamp()
    )

    parent: Mapped[Optional["WorkPlanCategory"]] = relationship(
        "WorkPlanCategory", remote_side="WorkPlanCategory.id", back_populates="children"
    )
    children: Mapped[List["WorkPlanCategory"]] = relationship(
        "WorkPlanCategory", back_populates="parent", passive_deletes=True
    )
    projects: Mapped[List["WorkPlanProject"]] = relationship(
        "WorkPlanProject", back_populates="category", passive_deletes=True
    )


class WorkPlanProject(Base):
    __tablename__ = "work_plan_projects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plan_year: Mapped[int] = mapped_column(Integer, nullable=False, default=2026)
    plan_type: Mapped[str] = mapped_column(String(30), nullable=False, default="plan_trabajo")
    item_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    category_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("work_plan_categories.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    weight_total: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    weight_2025: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    weight_2026: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    sheet_factor: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    alert_flag: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, default=_now, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False,
        default=_now,
        onupdate=_now,
        server_default=func.current_timestamp(),
    )

    category: Mapped[Optional[WorkPlanCategory]] = relationship("WorkPlanCategory", back_populates="projects")
    activities: Mapped[List["WorkPlanActivity"]] = relationship(
        "WorkPlanActivity",
        back_populates="project",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="(WorkPlanActivity.sort_order, WorkPlanActivity.id)",
    )


class WorkPlanActivity(Base):
    __tablename__ = "work_plan_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("work_plan_projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    expected_product: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    working_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    start_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    dnri_subdirection: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    responsible_area: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    interacting_area: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    required_resource: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    project_weight_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    target_pct_2025: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    target_pct_2026: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    executed_pct_2026: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    validation_status: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cutoff_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Columnas literales adicionales del Excel
    nro_dias: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    nro_meses: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    dias_fecha_limite: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    total_target_pct_2025: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    weighted_executed_pct: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    mes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    avance_proyectado: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    avance_efectivo: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    responsible_role: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    coordinator_role: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, default=_now, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False),
        nullable=False,
        default=_now,
        onupdate=_now,
        server_default=func.current_timestamp(),
    )

    project: Mapped[WorkPlanProject] = relationship("WorkPlanProject", back_populates="activities")
    assignments: Mapped[List["WorkPlanAssignment"]] = relationship(
        "WorkPlanAssignment",
        back_populates="activity",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="WorkPlanAssignment.id",
    )
    snapshots: Mapped[List["WorkPlanSnapshot"]] = relationship(
        "WorkPlanSnapshot",
        back_populates="activity",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class WorkPlanAssignment(Base):
    __tablename__ = "work_plan_assignments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    activity_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("work_plan_activities.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    person_name: Mapped[str] = mapped_column(String(150), nullable=False)
    role_title: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    assignment_type: Mapped[str] = mapped_column(String(30), nullable=False)

    activity: Mapped[WorkPlanActivity] = relationship("WorkPlanActivity", back_populates="assignments")
    user = relationship("User", foreign_keys=[user_id])


class WorkPlanSnapshot(Base):
    __tablename__ = "work_plan_snapshots"
    __table_args__ = (
        UniqueConstraint("activity_id", "snapshot_year", "snapshot_month", name="uq_work_plan_snapshot_period"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    activity_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("work_plan_activities.id", ondelete="CASCADE"), nullable=False
    )
    snapshot_year: Mapped[int] = mapped_column(Integer, nullable=False)
    snapshot_month: Mapped[int] = mapped_column(Integer, nullable=False)
    projected_progress: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    effective_progress: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    validation_status: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), nullable=False, default=_now, server_default=func.current_timestamp()
    )

    activity: Mapped[WorkPlanActivity] = relationship("WorkPlanActivity", back_populates="snapshots")
