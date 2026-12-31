"""
Esquemas Pydantic del módulo Plan de Trabajo 2026.

Reflejan las columnas literales almacenadas en PostgreSQL (sin valores inventados ni
defaults ficticios para celdas vacías).
"""
from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

PlanType = Literal["plan_trabajo", "levantamiento", "plan_accion"]
AssignmentType = Literal["responsable", "coordinador", "subdireccion", "responsable_corte"]


# ----------------------------------------------------------------- Categorías
class WorkPlanCategoryBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    parent_id: Optional[int] = None
    sort_order: int = 0


class WorkPlanCategoryCreate(WorkPlanCategoryBase):
    pass


class WorkPlanCategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    parent_id: Optional[int] = None
    clear_parent: bool = False
    sort_order: Optional[int] = None


class WorkPlanCategoryRead(WorkPlanCategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    level: int = 1
    project_count: int = 0
    created_at: datetime
    children: List["WorkPlanCategoryRead"] = Field(default_factory=list)


# --------------------------------------------------------------- Asignaciones
class WorkPlanAssignmentBase(BaseModel):
    user_id: Optional[int] = None
    person_name: str = Field(..., min_length=1, max_length=150)
    role_title: Optional[str] = Field(default=None, max_length=150)
    assignment_type: AssignmentType = "responsable"


class WorkPlanAssignmentPayload(WorkPlanAssignmentBase):
    pass


class WorkPlanAssignmentRead(WorkPlanAssignmentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    activity_id: int
    user_full_name: Optional[str] = None


# ----------------------------------------------------------------- Actividades
class WorkPlanActivityBase(BaseModel):
    description: str = Field(..., min_length=1)
    expected_product: Optional[str] = None
    working_days: Optional[int] = Field(default=None, ge=0)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    dnri_subdirection: Optional[str] = None
    responsible_area: Optional[str] = Field(default=None, max_length=100)
    interacting_area: Optional[str] = Field(default=None, max_length=150)
    required_resource: Optional[str] = Field(default=None, max_length=100)
    project_weight_pct: Optional[float] = Field(default=None, ge=0)
    target_pct_2025: Optional[float] = Field(default=None, ge=0)
    target_pct_2026: Optional[float] = Field(default=None, ge=0)
    executed_pct_2026: Optional[float] = Field(default=None, ge=0)
    validation_status: Optional[str] = None
    cutoff_date: Optional[date] = None
    sort_order: int = 0

    # Columnas exactas del Excel
    nro_dias: Optional[int] = None
    nro_meses: Optional[int] = None
    dias_fecha_limite: Optional[int] = None
    total_target_pct_2025: Optional[float] = None
    weighted_executed_pct: Optional[float] = None
    mes: Optional[int] = None
    avance_proyectado: Optional[float] = None
    avance_efectivo: Optional[float] = None
    responsible_role: Optional[str] = None
    coordinator_role: Optional[str] = None


class WorkPlanActivityCreate(WorkPlanActivityBase):
    project_id: int
    assignments: List[WorkPlanAssignmentPayload] = Field(default_factory=list)


class WorkPlanActivityUpdate(BaseModel):
    project_id: Optional[int] = None
    description: Optional[str] = Field(default=None, min_length=1)
    expected_product: Optional[str] = None
    working_days: Optional[int] = Field(default=None, ge=0)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    dnri_subdirection: Optional[str] = None
    responsible_area: Optional[str] = Field(default=None, max_length=100)
    interacting_area: Optional[str] = Field(default=None, max_length=150)
    required_resource: Optional[str] = Field(default=None, max_length=100)
    project_weight_pct: Optional[float] = Field(default=None, ge=0)
    target_pct_2025: Optional[float] = Field(default=None, ge=0)
    target_pct_2026: Optional[float] = Field(default=None, ge=0)
    executed_pct_2026: Optional[float] = Field(default=None, ge=0)
    validation_status: Optional[str] = None
    cutoff_date: Optional[date] = None
    sort_order: Optional[int] = None
    nro_dias: Optional[int] = None
    nro_meses: Optional[int] = None
    dias_fecha_limite: Optional[int] = None
    total_target_pct_2025: Optional[float] = None
    weighted_executed_pct: Optional[float] = None
    mes: Optional[int] = None
    avance_proyectado: Optional[float] = None
    avance_efectivo: Optional[float] = None
    responsible_role: Optional[str] = None
    coordinator_role: Optional[str] = None
    assignments: Optional[List[WorkPlanAssignmentPayload]] = None


class WorkPlanActivityRead(WorkPlanActivityBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    created_at: datetime
    updated_at: datetime
    assignments: List[WorkPlanAssignmentRead] = Field(default_factory=list)

    # Campos derivados en respuesta (no sustituyen los valores literales)
    total_days: Optional[int] = None
    total_months: Optional[int] = None
    days_remaining: Optional[int] = None
    month_number: Optional[int] = None
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    is_overdue: bool = False


# ------------------------------------------------------------------- Proyectos
class WorkPlanProjectBase(BaseModel):
    plan_year: int = Field(default=2026, ge=2000, le=2100)
    plan_type: PlanType = "plan_trabajo"
    item_number: Optional[int] = None
    category_id: Optional[int] = None
    name: str = Field(..., min_length=1)
    weight_total: Optional[float] = Field(default=None, ge=0)
    weight_2025: Optional[float] = Field(default=None, ge=0)
    weight_2026: Optional[float] = Field(default=None, ge=0)
    sheet_factor: Optional[float] = None
    alert_flag: Optional[str] = Field(default=None, max_length=20)


class WorkPlanProjectCreate(WorkPlanProjectBase):
    pass


class WorkPlanProjectUpdate(BaseModel):
    plan_year: Optional[int] = Field(default=None, ge=2000, le=2100)
    plan_type: Optional[PlanType] = None
    item_number: Optional[int] = None
    category_id: Optional[int] = None
    clear_category: bool = False
    name: Optional[str] = Field(default=None, min_length=1)
    weight_total: Optional[float] = Field(default=None, ge=0)
    weight_2025: Optional[float] = Field(default=None, ge=0)
    weight_2026: Optional[float] = Field(default=None, ge=0)
    sheet_factor: Optional[float] = None
    alert_flag: Optional[str] = Field(default=None, max_length=20)
    clear_alert_flag: bool = False


class WorkPlanProjectRead(WorkPlanProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_name: Optional[str] = None
    parent_category_id: Optional[int] = None
    parent_category_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    activities: List[WorkPlanActivityRead] = Field(default_factory=list)

    # Agregados reales de sus actividades
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    weighted_executed_pct: Optional[float] = None
    executed_ratio: Optional[float] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    activity_count: int = 0
    overdue_count: int = 0


# -------------------------------------------------------------------- Resumen
class WorkPlanBreakdownItem(BaseModel):
    key: str
    projects: int = 0
    activities: int = 0
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    overdue: int = 0
    without_validation: int = 0


class WorkPlanMonthItem(BaseModel):
    month: int
    activities: int = 0
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    cumulative_projected: Optional[float] = None
    cumulative_effective: Optional[float] = None


class WorkPlanSummary(BaseModel):
    plan_year: int
    plan_type: Optional[str] = None
    as_of: date
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    total_weight_2026: Optional[float] = None
    total_weighted_executed: Optional[float] = None
    weighted_progress_ratio: Optional[float] = None
    total_projects: int = 0
    total_activities: int = 0
    overdue_activities: int = 0
    without_validation: int = 0
    with_validation: int = 0
    by_subdirection: List[WorkPlanBreakdownItem] = Field(default_factory=list)
    by_month: List[WorkPlanMonthItem] = Field(default_factory=list)
    by_plan_type: List[WorkPlanBreakdownItem] = Field(default_factory=list)


# ------------------------------------------------------------------ Snapshots
class WorkPlanSnapshotCreate(BaseModel):
    plan_year: int = Field(default=2026, ge=2000, le=2100)
    plan_month: int = Field(..., ge=1, le=12)
    plan_type: Optional[PlanType] = None


class WorkPlanSnapshotRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    activity_id: int
    snapshot_year: int
    snapshot_month: int
    projected_progress: float
    effective_progress: float
    validation_status: Optional[str] = None
    created_at: datetime


class WorkPlanSnapshotPeriod(BaseModel):
    snapshot_year: int
    snapshot_month: int
    plan_type: Optional[str] = None
    activities: int = 0
    projected_progress: float = 0.0
    effective_progress: float = 0.0
    with_validation: int = 0
    without_validation: int = 0
    created_at: Optional[datetime] = None


class WorkPlanSnapshotResult(BaseModel):
    snapshot_year: int
    snapshot_month: int
    plan_type: Optional[str] = None
    inserted: int = 0
    updated: int = 0
    projected_progress: float = 0.0
    effective_progress: float = 0.0


class WorkPlanResponsibleOption(BaseModel):
    person_name: str
    user_id: Optional[int] = None
    assignment_types: List[str] = Field(default_factory=list)
    activity_count: int = 0


class WorkPlanSubdirectionOption(BaseModel):
    value: str
    activity_count: int = 0


class WorkPlanPermissions(BaseModel):
    can_edit: bool
    can_validate: bool
    can_delete: bool
    can_manage_categories: bool
    can_snapshot: bool
    scope: str


WorkPlanCategoryRead.model_rebuild()

__all__: List[str] = [name for name in dir() if name.startswith("WorkPlan")] + [
    "PlanType",
    "AssignmentType",
]
