from typing import Dict, Any

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.user import User
from app.schemas.rules import PointRuleRead, PointRuleUpdate
from app.services.metrics_engine import get_or_create_point_rules, recalculate_activities

router = APIRouter(prefix="/api/rules", tags=["Reglas de Puntos"])


@router.get("", response_model=PointRuleRead)
def get_point_rules(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> PointRuleRead:
    rule = get_or_create_point_rules(db)
    return PointRuleRead.model_validate(rule)


@router.put("")
def update_point_rules(
    payload: PointRuleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("configurePenalties")),
) -> Dict[str, Any]:
    rule = get_or_create_point_rules(db)
    rule.penalizacion_dia_puntos = payload.penalizacion_dia_puntos
    rule.penalizacion_max_puntos = payload.penalizacion_max_puntos
    rule.bonificacion_dia_puntos = payload.bonificacion_dia_puntos
    rule.bonificacion_max_puntos = payload.bonificacion_max_puntos
    rule.umbral_bonificacion = payload.umbral_bonificacion
    rule.updated_by_id = current_user.id
    db.flush()

    # Recalcula todo el histórico en PostgreSQL al guardar reglas
    recalculated_count = recalculate_activities(db)
    db.commit()
    db.refresh(rule)

    return {
        "rules": PointRuleRead.model_validate(rule),
        "recalculated_activities": recalculated_count,
    }
