from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, has_permission, require_permission
from app.core.database import get_db
from app.models.activity import Activity, EvaluationHistory
from app.models.user import User
from app.schemas.activity import ActivityCreate, ActivityRead, ActivityUpdate
from app.services.metrics_engine import recalculate_activities

router = APIRouter(prefix="/api/activities", tags=["Actividades"])


def serialize_activity(act: Activity, eval_count: int = 0) -> ActivityRead:
    owner = act.owner
    return ActivityRead(
        id=act.id,
        user_id=act.user_id,
        user_full_name=owner.full_name if owner else f"Usuario #{act.user_id}",
        user_username=owner.username if owner else "",
        role_name=owner.role_name if owner else "",
        team_name=owner.team_name if owner else "",
        risk_domain=getattr(act, "risk_domain", None)
        or (getattr(owner, "risk_domain", "Operativo") if owner else "Operativo"),
        weekly_goal_hours=owner.weekly_goal_hours if owner else 24.0,
        record_date=act.record_date,
        iso_year=act.iso_year,
        iso_week=act.iso_week,
        week_label=act.week_label,
        origin=act.origin,
        macro_activity=act.macro_activity,
        description=act.description,
        priority=act.priority,
        assigned_hours=act.assigned_hours,
        due_date=act.due_date,
        actual_delivery=act.actual_delivery,
        is_historical_import=bool(getattr(act, "is_historical_import", False)),
        weekly_total_hours=act.weekly_total_hours,
        factor_p=act.factor_p,
        delay_days=act.delay_days,
        early_days=act.early_days,
        status=act.status,
        penalty_points=act.penalty_points,
        bonus_points=act.bonus_points,
        net_points=act.net_points,
        productivity_score=act.productivity_score,
        quality_score=act.quality_score,
        timeliness_score=act.timeliness_score,
        id_base=act.id_base,
        id_final=act.id_final,
        latest_justification=act.latest_justification,
        evaluation_count=eval_count,
        created_at=act.created_at,
        updated_at=act.updated_at,
    )


def _get_eval_counts(db: Session, activity_ids: List[int]) -> dict[int, int]:
    if not activity_ids:
        return {}
    rows = db.execute(
        select(EvaluationHistory.activity_id, func.count(EvaluationHistory.id))
        .where(EvaluationHistory.activity_id.in_(activity_ids))
        .group_by(EvaluationHistory.activity_id)
    ).all()
    return {row[0]: int(row[1]) for row in rows}


@router.get("", response_model=List[ActivityRead])
def list_activities(
    months: Optional[List[int]] = Query(default=None),
    priorities: Optional[List[str]] = Query(default=None),
    weeks: Optional[List[int]] = Query(default=None),
    user_ids: Optional[List[int]] = Query(default=None),
    roles: Optional[List[str]] = Query(default=None),
    teams: Optional[List[str]] = Query(default=None),
    origins: Optional[List[str]] = Query(default=None),
    risk_domain: Optional[str] = Query(default=None),
    risk_domains: Optional[List[str]] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[ActivityRead]:
    # Subconsulta agrupada para contar evaluaciones sin N+1 (1 sola consulta SQL con joinedload)
    eval_counts_sq = (
        select(
            EvaluationHistory.activity_id.label("activity_id"),
            func.count(EvaluationHistory.id).label("eval_count"),
        )
        .group_by(EvaluationHistory.activity_id)
        .subquery()
    )

    priority_order = case(
        {"Alta": 1, "Media": 2, "Normal": 3},
        value=Activity.priority,
        else_=4,
    )

    stmt = (
        select(Activity, func.coalesce(eval_counts_sq.c.eval_count, 0).label("eval_count"))
        .options(joinedload(Activity.owner))
        .outerjoin(eval_counts_sq, Activity.id == eval_counts_sq.c.activity_id)
    )

    # Aislamiento estricto en backend para usuarios sin viewGlobalDashboard (ej. Gestor)
    is_global = has_permission(current_user, "viewGlobalDashboard")
    if not is_global:
        stmt = stmt.where(Activity.user_id == current_user.id)
    else:
        if user_ids:
            stmt = stmt.where(Activity.user_id.in_(user_ids))

        # Filtro por dominio de riesgo (solo para perfiles con vista global)
        domains_filter: List[str] = []
        if risk_domains:
            domains_filter.extend([d for d in risk_domains if d and d != "Todos"])
        if risk_domain and risk_domain != "Todos":
            domains_filter.append(risk_domain)
        if domains_filter:
            stmt = stmt.where(Activity.risk_domain.in_(list(set(domains_filter))))

    if priorities:
        stmt = stmt.where(Activity.priority.in_(priorities))
    if weeks:
        stmt = stmt.where(Activity.iso_week.in_(weeks))
    if origins:
        stmt = stmt.where(Activity.origin.in_(origins))

    stmt = stmt.order_by(priority_order.asc(), Activity.record_date.desc(), Activity.id.desc())
    rows = db.execute(stmt).unique().all()

    month_set = set(months) if months else None
    role_set = set(roles) if (is_global and roles) else None
    team_set = set(teams) if (is_global and teams) else None

    result: List[ActivityRead] = []
    for act, eval_count in rows:
        if month_set is not None and (not act.record_date or act.record_date.month not in month_set):
            continue
        if role_set is not None and (not act.owner or act.owner.role_name not in role_set):
            continue
        if team_set is not None and (not act.owner or act.owner.team_name not in team_set):
            continue
        result.append(serialize_activity(act, int(eval_count or 0)))

    return result


@router.post("", response_model=ActivityRead, status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: ActivityCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("createActivities")),
) -> ActivityRead:
    if has_permission(current_user, "viewGlobalDashboard") and payload.user_id is not None:
        target_user = db.get(User, payload.user_id)
        if target_user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Usuario asignado no encontrado.",
            )
        target_user_id = target_user.id
        target_domain = getattr(target_user, "risk_domain", "Operativo") or "Operativo"
    else:
        target_user_id = current_user.id
        target_domain = getattr(current_user, "risk_domain", "Operativo") or "Operativo"

    activity = Activity(
        user_id=target_user_id,
        created_by_id=current_user.id,
        risk_domain=getattr(payload, "risk_domain", None) or target_domain,
        record_date=payload.record_date,
        origin=payload.origin.strip(),
        macro_activity=payload.macro_activity.strip(),
        description=payload.description.strip(),
        priority=payload.priority,
        assigned_hours=payload.assigned_hours,
        due_date=payload.due_date,
        actual_delivery=payload.actual_delivery,
    )
    db.add(activity)
    db.flush()

    recalculate_activities(db, user_ids=[target_user_id])
    db.commit()

    refreshed = db.scalar(
        select(Activity).options(joinedload(Activity.owner)).where(Activity.id == activity.id)
    )
    return serialize_activity(refreshed, 0)


@router.patch("/{activity_id}", response_model=ActivityRead)
def update_activity(
    activity_id: int,
    payload: ActivityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ActivityRead:
    activity = db.scalar(
        select(Activity).options(joinedload(Activity.owner)).where(Activity.id == activity_id)
    )
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")

    is_global = has_permission(current_user, "viewGlobalDashboard")
    is_owner = activity.user_id == current_user.id

    if not is_global and not is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permiso para modificar actividades de otro usuario.",
        )

    can_edit_fields = has_permission(current_user, "editOwnActivities")
    can_edit_due = has_permission(current_user, "editDueDates")

    if not can_edit_fields and not can_edit_due:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos de edición de actividades.",
        )

    affected_users = {activity.user_id}

    if payload.due_date is not None and payload.due_date != activity.due_date:
        if not can_edit_due:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tiene permiso para reprogramar la fecha compromiso (editDueDates).",
            )
        activity.due_date = payload.due_date

    # Campos generales
    general_fields_requested = any(
        [
            payload.user_id is not None,
            payload.record_date is not None,
            payload.origin is not None,
            payload.macro_activity is not None,
            payload.description is not None,
            payload.priority is not None,
            payload.assigned_hours is not None,
            payload.actual_delivery is not None,
            payload.clear_actual_delivery,
        ]
    )
    if general_fields_requested and not can_edit_fields:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permiso para editar datos de la actividad (editOwnActivities).",
        )

    if payload.user_id is not None and payload.user_id != activity.user_id:
        if not is_global:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo perfiles con vista global pueden reasignar responsables.",
            )
        new_owner = db.get(User, payload.user_id)
        if new_owner is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Nuevo responsable no encontrado.")
        activity.user_id = new_owner.id
        activity.risk_domain = getattr(new_owner, "risk_domain", activity.risk_domain) or activity.risk_domain
        affected_users.add(new_owner.id)

    if payload.record_date is not None:
        activity.record_date = payload.record_date
    if payload.origin is not None:
        activity.origin = payload.origin.strip()
    if payload.macro_activity is not None:
        activity.macro_activity = payload.macro_activity.strip()
    if payload.description is not None:
        activity.description = payload.description.strip()
    if payload.priority is not None:
        activity.priority = payload.priority
    if payload.assigned_hours is not None:
        activity.assigned_hours = payload.assigned_hours
    if payload.clear_actual_delivery:
        activity.actual_delivery = None
    elif payload.actual_delivery is not None:
        activity.actual_delivery = payload.actual_delivery

    db.flush()
    recalculate_activities(db, user_ids=affected_users)
    db.commit()

    refreshed = db.scalar(
        select(Activity).options(joinedload(Activity.owner)).where(Activity.id == activity.id)
    )
    counts = _get_eval_counts(db, [activity.id])
    return serialize_activity(refreshed, counts.get(activity.id, 0))


@router.delete("/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(
    activity_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("deleteActivities")),
) -> None:
    activity = db.get(Activity, activity_id)
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")
    if not has_permission(current_user, "viewGlobalDashboard") and activity.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permiso para eliminar actividades de otro usuario.",
        )
    owner_id = activity.user_id
    db.delete(activity)
    db.flush()
    recalculate_activities(db, user_ids=[owner_id])
    db.commit()
