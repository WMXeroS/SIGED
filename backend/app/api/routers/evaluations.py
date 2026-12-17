from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, has_permission, require_permission
from app.api.routers.activities import serialize_activity
from app.core.database import get_db
from app.models.activity import Activity, EvaluationHistory
from app.models.user import User
from app.schemas.activity import EvaluationCreate, EvaluationRead
from app.services.metrics_engine import recalculate_activities

router = APIRouter(prefix="/api/evaluations", tags=["Evaluaciones"])


@router.get("/activity/{activity_id}", response_model=List[EvaluationRead])
def list_activity_evaluations(
    activity_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[EvaluationRead]:
    activity = db.get(Activity, activity_id)
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")
    if not has_permission(current_user, "viewGlobalDashboard") and activity.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene acceso a evaluaciones de otro usuario.",
        )
    entries = db.scalars(
        select(EvaluationHistory)
        .where(EvaluationHistory.activity_id == activity_id)
        .order_by(EvaluationHistory.created_at.desc(), EvaluationHistory.id.desc())
    ).all()
    return [EvaluationRead.model_validate(e) for e in entries]


@router.post("/activity/{activity_id}")
def grade_activity(
    activity_id: int,
    payload: EvaluationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("gradeActivities")),
) -> Dict[str, Any]:
    activity = db.scalar(
        select(Activity).options(joinedload(Activity.owner)).where(Activity.id == activity_id)
    )
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")

    activity.quality_score = round(payload.quality_score, 2)
    activity.timeliness_score = round(payload.timeliness_score, 2)
    activity.latest_justification = payload.justification.strip()
    db.flush()

    recalculate_activities(db, user_ids=[activity.user_id])
    db.flush()

    # Registro inmutable en evaluation_history
    history_entry = EvaluationHistory(
        activity_id=activity.id,
        evaluator_id=current_user.id,
        evaluator_name=current_user.full_name,
        quality_score=float(activity.quality_score),
        timeliness_score=float(activity.timeliness_score),
        productivity_score_snapshot=float(activity.productivity_score),
        id_base_snapshot=float(activity.id_base or 0.0),
        bonus_points_snapshot=float(activity.bonus_points or 0.0),
        id_final_snapshot=float(activity.id_final or 0.0),
        justification=payload.justification.strip(),
    )
    db.add(history_entry)
    db.commit()
    db.refresh(history_entry)

    refreshed = db.scalar(
        select(Activity).options(joinedload(Activity.owner)).where(Activity.id == activity.id)
    )
    eval_count = int(
        db.scalar(
            select(func.count(EvaluationHistory.id)).where(
                EvaluationHistory.activity_id == activity.id
            )
        )
        or 0
    )

    return {
        "activity": serialize_activity(refreshed, eval_count),
        "evaluation": EvaluationRead.model_validate(history_entry),
    }
