from collections import defaultdict
from datetime import date
from typing import Dict, Iterable, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.activity import Activity
from app.models.catalog import PointRule
from app.models.user import User

PRIORITY_RANK = {"Alta": 1, "Media": 2, "Normal": 3}


def clamp(min_val: float, max_val: float, val: float) -> float:
    return max(min_val, min(max_val, val))


def get_or_create_point_rules(db: Session) -> PointRule:
    rule = db.scalar(select(PointRule).order_by(PointRule.id.asc()).limit(1))
    if rule is None:
        rule = PointRule(
            penalizacion_dia_puntos=3.0,
            penalizacion_max_puntos=30.0,
            bonificacion_dia_puntos=2.0,
            bonificacion_max_puntos=10.0,
            umbral_bonificacion=85.0,
        )
        db.add(rule)
        db.commit()
        db.refresh(rule)
    return rule


def compute_iso_week(record_date: date) -> Tuple[int, int, str]:
    iso_year, iso_week, _ = record_date.isocalendar()
    return iso_year, iso_week, f"S{iso_week}"


def compute_evaluation_preview(
    productivity_score: float,
    quality_score: float,
    timeliness_score: float,
    early_days: int,
    rules: PointRule,
    is_historical: bool = False,
) -> Dict[str, float]:
    """Calcula ID Base, bonificación y ID Final al instante para una evaluación."""
    if is_historical:
        id_base = round(
            clamp(
                0.0,
                100.0,
                0.30 * productivity_score + 0.40 * quality_score + 0.30 * timeliness_score,
            ),
            2,
        )
        return {"id_base": id_base, "bonus_points": 0.0, "id_final": id_base}

    id_base = round(
        clamp(0.0, 100.0, 0.40 * productivity_score + 0.30 * quality_score + 0.30 * timeliness_score),
        2,
    )
    if early_days > 0 and id_base >= rules.umbral_bonificacion:
        bonus_points = round(
            min(early_days * rules.bonificacion_dia_puntos, rules.bonificacion_max_puntos),
            2,
        )
    else:
        bonus_points = 0.0
    id_final = round(clamp(0.0, 100.0, id_base + bonus_points), 2)
    return {
        "id_base": id_base,
        "bonus_points": bonus_points,
        "id_final": id_final,
    }


def recalculate_activities(
    db: Session,
    user_ids: Optional[Iterable[int]] = None,
    reference_today: Optional[date] = None,
) -> int:
    """
    Recalcula las métricas de actividades en la base de datos:
    - Para registros históricos migrados del Excel (`due_date is None` / `is_historical_import=True`):
      * Respeta el Estado original (`Terminado`/`Retrasado`), sin atrasos ni bonos ficticios (`penalty=0`, `bonus=0`).
      * Aplica la fórmula semanal del Excel: MIN(PROMEDIO(Factor P semanal) * cantidad_sem, 1.0) * 100.
      * Calcula ID = 0.30*Productividad + 0.40*Calidad + 0.30*Oportuno.
    - Para nuevas actividades creadas en SIGED (`due_date` = Fecha de Inicio, `actual_delivery` = Fecha de Entrega):
      * Si `actual_delivery` > `due_date` -> estado "Retrasado", con `delay_days` y penalización por atraso.
      * Si `actual_delivery` <= `due_date` y `actual_delivery` <= hoy -> estado "Terminado".
      * Si `actual_delivery` es futura (<= `due_date`) -> estado "En Proceso".
      * Si no tiene `actual_delivery`: "Retrasado" si hoy > `due_date`, si no "En Proceso".
    """
    rules = get_or_create_point_rules(db)
    today = reference_today or date.today()

    stmt = select(Activity)
    if user_ids is not None:
        ids_list = list(set(user_ids))
        if not ids_list:
            return 0
        stmt = stmt.where(Activity.user_id.in_(ids_list))

    activities: List[Activity] = list(db.scalars(stmt).all())
    if not activities:
        return 0

    owner_ids = list({act.user_id for act in activities})
    users = db.scalars(select(User).where(User.id.in_(owner_ids))).all()
    goal_by_user: Dict[int, float] = {
        u.id: (u.weekly_goal_hours if u.weekly_goal_hours and u.weekly_goal_hours > 0 else 40.0)
        for u in users
    }

    # Agrupar por (user_id, iso_year, iso_week)
    weekly_groups: Dict[Tuple[int, int, int], List[Activity]] = defaultdict(list)
    for act in activities:
        iso_year, iso_week, week_label = compute_iso_week(act.record_date)
        act.iso_year = iso_year
        act.iso_week = iso_week
        act.week_label = week_label
        weekly_groups[(act.user_id, iso_year, iso_week)].append(act)

    for (uid, _iso_year, _iso_week), group in weekly_groups.items():
        weekly_goal = goal_by_user.get(uid, 40.0)
        weekly_total_hours = sum(float(a.assigned_hours or 0.0) for a in group)
        weekly_count = len(group)

        # Productividad para filas modernas (con meta semanal)
        modern_factor_p = [float(a.assigned_hours or 0.0) / weekly_goal for a in group]
        modern_avg_fp = sum(modern_factor_p) / weekly_count
        modern_base_prod = min(modern_avg_fp * weekly_count, 1.0) * 100.0

        # Productividad exacta del Excel histórico (Factor P = Horas / Total Horas Semanales)
        denom_hist = weekly_total_hours if weekly_total_hours > 0 else weekly_goal
        hist_factor_p = [float(a.assigned_hours or 0.0) / denom_hist for a in group]
        hist_avg_fp = sum(hist_factor_p) / weekly_count
        hist_base_prod = min(hist_avg_fp * weekly_count, 1.0) * 100.0

        for act in group:
            act.weekly_total_hours = round(weekly_total_hours, 2)
            is_hist = bool(act.is_historical_import or act.due_date is None)

            if is_hist:
                act.factor_p = round(float(act.assigned_hours or 0.0) / denom_hist, 4)
                act.delay_days = 0
                act.early_days = 0
                act.penalty_points = 0.0
                act.bonus_points = 0.0
                act.net_points = 0.0
                act.productivity_score = round(clamp(0.0, 100.0, hist_base_prod), 2)
                if not act.status:
                    act.status = "Terminado"
                q = float(act.quality_score) if act.quality_score is not None else 0.0
                t = float(act.timeliness_score) if act.timeliness_score is not None else 0.0
                act.id_base = round(
                    clamp(0.0, 100.0, 0.30 * act.productivity_score + 0.40 * q + 0.30 * t),
                    2,
                )
                act.id_final = act.id_base
                continue

            # Actividad moderna: due_date = Fecha de Inicio, actual_delivery = Fecha de Entrega
            act.factor_p = round(float(act.assigned_hours or 0.0) / weekly_goal, 4)

            if act.actual_delivery is not None:
                diff = (act.actual_delivery - act.due_date).days
                act.delay_days = max(0, diff)
                act.early_days = max(0, -diff)

                if act.delay_days > 0:
                    act.status = "Retrasado"
                elif act.actual_delivery <= today:
                    act.status = "Terminado"
                else:
                    act.status = "En Proceso"
            else:
                act.delay_days = max(0, (today - act.due_date).days)
                act.early_days = 0
                act.status = "Retrasado" if act.delay_days > 0 else "En Proceso"

            act.penalty_points = round(
                min(act.delay_days * rules.penalizacion_dia_puntos, rules.penalizacion_max_puntos),
                2,
            )
            act.productivity_score = round(
                clamp(0.0, 100.0, modern_base_prod - act.penalty_points),
                2,
            )

            if act.quality_score is not None and act.timeliness_score is not None:
                preview = compute_evaluation_preview(
                    productivity_score=act.productivity_score,
                    quality_score=float(act.quality_score),
                    timeliness_score=float(act.timeliness_score),
                    early_days=act.early_days,
                    rules=rules,
                    is_historical=False,
                )
                act.id_base = preview["id_base"]
                act.bonus_points = preview["bonus_points"]
                act.id_final = preview["id_final"]
            else:
                act.id_base = None
                act.bonus_points = 0.0
                act.id_final = None

            act.net_points = round(act.bonus_points - act.penalty_points, 2)

    db.flush()
    return len(activities)


def sort_activities_mandatory(activities: List[Activity]) -> List[Activity]:
    """Ordenamiento obligatorio: Prioridad (Alta -> Media -> Normal), luego record_date DESC."""
    return sorted(
        activities,
        key=lambda a: (
            PRIORITY_RANK.get(a.priority, 99),
            -a.record_date.toordinal(),
            -a.id,
        ),
    )


def recalculate_all_history(db: Session, reference_today: Optional[date] = None) -> int:
    """Recalcula todo el histórico de actividades en PostgreSQL."""
    return recalculate_activities(db, user_ids=None, reference_today=reference_today)
