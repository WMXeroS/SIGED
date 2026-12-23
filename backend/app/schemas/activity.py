from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

PriorityType = Literal["Alta", "Media", "Normal"]
RiskDomainType = Literal["Operativo", "Continuidad", "Financiero"]


class ActivityCreate(BaseModel):
    user_id: Optional[int] = None
    risk_domain: Optional[RiskDomainType] = None
    record_date: date
    origin: str = Field(..., min_length=1, max_length=120)
    macro_activity: str = Field(..., min_length=1, max_length=300)
    description: str = Field(..., min_length=2, max_length=1500)
    priority: PriorityType = "Normal"
    assigned_hours: float = Field(..., gt=0, le=168)
    due_date: Optional[date] = None
    actual_delivery: Optional[date] = None


class ActivityUpdate(BaseModel):
    user_id: Optional[int] = None
    risk_domain: Optional[RiskDomainType] = None
    record_date: Optional[date] = None
    origin: Optional[str] = Field(default=None, min_length=1, max_length=120)
    macro_activity: Optional[str] = Field(default=None, min_length=1, max_length=300)
    description: Optional[str] = Field(default=None, min_length=2, max_length=1500)
    priority: Optional[PriorityType] = None
    assigned_hours: Optional[float] = Field(default=None, gt=0, le=168)
    due_date: Optional[date] = None
    actual_delivery: Optional[date] = None
    clear_actual_delivery: bool = False


class EvaluationCreate(BaseModel):
    quality_score: float = Field(..., ge=0, le=100)
    timeliness_score: float = Field(..., ge=0, le=100)
    justification: str = Field(default="", max_length=600)


class EvaluationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    activity_id: int
    evaluator_id: Optional[int]
    evaluator_name: str
    quality_score: float
    timeliness_score: float
    productivity_score_snapshot: float
    id_base_snapshot: float
    bonus_points_snapshot: float
    id_final_snapshot: float
    justification: str
    created_at: datetime


class ActivityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    user_full_name: str
    user_username: str
    role_name: str
    team_name: str
    risk_domain: str = "Operativo"
    weekly_goal_hours: float

    record_date: date
    iso_year: int
    iso_week: int
    week_label: str

    origin: str
    macro_activity: str
    description: str
    priority: str
    assigned_hours: float

    due_date: Optional[date]
    actual_delivery: Optional[date]
    is_historical_import: bool = False

    weekly_total_hours: float
    factor_p: float
    delay_days: int
    early_days: int
    status: str

    penalty_points: float
    bonus_points: float
    net_points: float

    productivity_score: float
    quality_score: Optional[float]
    timeliness_score: Optional[float]
    id_base: Optional[float]
    id_final: Optional[float]
    latest_justification: Optional[str]
    evaluation_count: int = 0

    created_at: datetime
    updated_at: datetime


class ExportRequest(BaseModel):
    cutoff_note: str = Field(default="", max_length=500)
    include_evaluations_sheet: bool = True
    include_ranking_sheet: bool = True
    filters: Dict[str, Any] = Field(default_factory=dict)


class ExportHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    exported_by_id: Optional[int]
    exported_by_name: str
    cutoff_note: str
    filename: str
    sheets_included: List[str]
    record_count: int
    filters_snapshot: Dict[str, Any]
    created_at: datetime
