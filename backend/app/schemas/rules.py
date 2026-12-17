from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

CatalogType = Literal["ROLES", "TEAMS", "ORIGINS", "MACRO_ACTIVITIES"]


class PointRuleRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    penalizacion_dia_puntos: float
    penalizacion_max_puntos: float
    bonificacion_dia_puntos: float
    bonificacion_max_puntos: float
    umbral_bonificacion: float
    updated_by_id: Optional[int] = None
    updated_at: datetime


class PointRuleUpdate(BaseModel):
    penalizacion_dia_puntos: float = Field(..., ge=0, le=50)
    penalizacion_max_puntos: float = Field(..., ge=0, le=100)
    bonificacion_dia_puntos: float = Field(..., ge=0, le=50)
    bonificacion_max_puntos: float = Field(..., ge=0, le=100)
    umbral_bonificacion: float = Field(..., ge=0, le=100)


class CatalogItemCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=300)
    sub_group: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=255)
    active: bool = True


class CatalogItemUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=300)
    sub_group: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=255)
    active: Optional[bool] = None


class CatalogItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    sub_group: Optional[str] = None
    description: Optional[str] = None
    active: bool
    created_at: datetime
