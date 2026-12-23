from datetime import datetime
from typing import Dict, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

ProfileType = Literal["admin", "subdirectora", "director", "gestor"]
RiskDomainType = Literal["Operativo", "Continuidad", "Financiero"]


class PermissionsSchema(BaseModel):
    viewGlobalDashboard: bool = False
    exportExcel: bool = False
    createActivities: bool = True
    editOwnActivities: bool = True
    editDueDates: bool = False
    gradeActivities: bool = False
    deleteActivities: bool = False
    configurePenalties: bool = False
    manageUsers: bool = False
    manageCatalogs: bool = False


class UserBase(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    profile: ProfileType = "gestor"
    role_name: str = Field(..., min_length=1, max_length=80)
    team_name: str = Field(..., min_length=1, max_length=80)
    risk_domain: RiskDomainType = "Operativo"
    weekly_goal_hours: float = Field(default=40.0, gt=0, le=168)
    active: bool = True
    is_staff_only: bool = False


class UserCreate(UserBase):
    username: Optional[str] = Field(default=None, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)
    permissions: Optional[Dict[str, bool]] = None


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    username: Optional[str] = Field(default=None, min_length=2, max_length=64)
    password: Optional[str] = Field(default=None, min_length=4, max_length=128)
    profile: Optional[ProfileType] = None
    role_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    team_name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    risk_domain: Optional[RiskDomainType] = None
    weekly_goal_hours: Optional[float] = Field(default=None, gt=0, le=168)
    active: Optional[bool] = None
    permissions: Optional[Dict[str, bool]] = None


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    username: str
    profile: str
    role_name: str
    team_name: str
    risk_domain: str = "Operativo"
    weekly_goal_hours: float
    active: bool
    is_staff_only: bool = False
    permissions: Dict[str, bool]
    created_at: datetime
    updated_at: datetime


class UserOption(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    username: str
    profile: str
    role_name: str
    team_name: str
    risk_domain: str = "Operativo"
    weekly_goal_hours: float
    active: bool
    is_staff_only: bool = False


class UsernamePreviewResponse(BaseModel):
    suggested_username: str
