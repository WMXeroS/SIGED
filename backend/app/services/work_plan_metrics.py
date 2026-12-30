"""
Agregación y métricas del módulo Plan de Trabajo 2026 basadas estrictamente
en los valores reales almacenados en PostgreSQL (sin fórmulas asumidas ni
constantes mágicas).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Dict, List, Optional, Sequence, Set, Tuple

from app.models.work_plan import WorkPlanActivity, WorkPlanProject

EPS = 1e-12


# ------------------------------------------------------------------ fechas
def excel_total_days(start: Optional[date], end: Optional[date]) -> Optional[int]:
    if not start or not end:
        return None
    return (end - start).days + 1


def excel_total_months(start: Optional[date], end: Optional[date]) -> Optional[int]:
    if not start or not end:
        return None
    return (end.year - start.year) * 12 + end.month - start.month + 1


def days_remaining(end: Optional[date], today: date) -> Optional[int]:
    if not end:
        return None
    return (end - today).days


def month_number(act: WorkPlanActivity) -> Optional[int]:
    if act.mes is not None:
        return act.mes
    if act.end_date:
        return act.end_date.month
    if act.cutoff_date:
        return act.cutoff_date.month
    return None


def add_workdays(start: date, workdays: int) -> date:
    current = start
    remaining = int(workdays or 0)
    step = 1 if remaining >= 0 else -1
    while remaining != 0:
        current += timedelta(days=step)
        if current.weekday() < 5:
            remaining -= step
    return current


# ---------------------------------------------------------------- métricas
@dataclass
class ActivityMetrics:
    total_days: Optional[int]
    total_months: Optional[int]
    days_remaining: Optional[int]
    month_number: Optional[int]
    projected_progress: Optional[float]
    effective_progress: Optional[float]
    is_overdue: bool


@dataclass
class ProjectMetrics:
    projected_progress: Optional[float] = None
    effective_progress: Optional[float] = None
    weighted_executed_pct: Optional[float] = None
    executed_ratio: Optional[float] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    activity_count: int = 0
    overdue_count: int = 0
    activities: Dict[int, ActivityMetrics] = field(default_factory=dict)


def _sum_optional(values: Sequence[Optional[float]]) -> Optional[float]:
    present = [float(v) for v in values if v is not None]
    if not present:
        return None
    return sum(present)


def compute_project_metrics(project: WorkPlanProject, today: date) -> ProjectMetrics:
    acts: Sequence[WorkPlanActivity] = list(project.activities or [])
    pm = ProjectMetrics(activity_count=len(acts))

    proj_vals: List[Optional[float]] = []
    eff_vals: List[Optional[float]] = []
    sum_target = 0.0
    sum_exec = 0.0
    has_exec = False

    for a in acts:
        target = a.target_pct_2026 if a.target_pct_2026 is not None else a.project_weight_pct
        executed = a.executed_pct_2026

        if target is not None:
            sum_target += float(target)
        if executed is not None:
            sum_exec += float(executed)
            has_exec = True

        # weighted_executed_pct es único por proyecto: toma el primer valor no nulo
        if pm.weighted_executed_pct is None and a.weighted_executed_pct is not None:
            pm.weighted_executed_pct = float(a.weighted_executed_pct)

        # Cálculo en vivo de días restantes (no usa dias_fecha_limite congelado del Excel)
        live_days_rem = days_remaining(a.end_date, today)
        overdue = bool(
            live_days_rem is not None
            and live_days_rem < 0
            and target is not None
            and target > EPS
            and (executed is None or float(executed) + 1e-9 < float(target))
        )

        am = ActivityMetrics(
            total_days=a.nro_dias if a.nro_dias is not None else excel_total_days(a.start_date, a.end_date),
            total_months=a.nro_meses if a.nro_meses is not None else excel_total_months(a.start_date, a.end_date),
            days_remaining=live_days_rem,
            month_number=month_number(a),
            projected_progress=float(a.avance_proyectado) if a.avance_proyectado is not None else None,
            effective_progress=float(a.avance_efectivo) if a.avance_efectivo is not None else None,
            is_overdue=overdue,
        )
        pm.activities[a.id] = am
        proj_vals.append(am.projected_progress)
        eff_vals.append(am.effective_progress)

        if overdue:
            pm.overdue_count += 1
        if a.start_date and (pm.start_date is None or a.start_date < pm.start_date):
            pm.start_date = a.start_date
        if a.end_date and (pm.end_date is None or a.end_date > pm.end_date):
            pm.end_date = a.end_date

    pm.projected_progress = _sum_optional(proj_vals)
    pm.effective_progress = _sum_optional(eff_vals)
    if sum_target > EPS and has_exec:
        pm.executed_ratio = sum_exec / sum_target
    else:
        pm.executed_ratio = None
    return pm


def compute_all(projects: Sequence[WorkPlanProject], today: date) -> Dict[int, ProjectMetrics]:
    return {p.id: compute_project_metrics(p, today) for p in projects}


def summarize(
    projects: Sequence[WorkPlanProject],
    metrics: Dict[int, ProjectMetrics],
    visible_activity_ids: Optional[Set[int]] = None,
) -> dict:
    """
    Suma directamente los valores reales almacenados de `avance_proyectado` y
    `avance_efectivo`. Si ningún registro tiene valor en esa columna (ej. Levantamiento),
    devuelve `None` en lugar de inventar cifras.
    """
    by_type: Dict[str, dict] = {}
    by_sub: Dict[str, dict] = {}
    month_rows: Dict[int, dict] = {
        m: {"activities": 0, "proj_vals": [], "eff_vals": []} for m in range(1, 13)
    }

    total_projects = 0
    total_activities = 0
    overdue_activities = 0
    without_validation = 0
    with_validation = 0
    all_proj_vals: List[Optional[float]] = []
    all_eff_vals: List[Optional[float]] = []
    project_w26_vals: List[Optional[float]] = []
    project_weighted_exec_vals: List[Optional[float]] = []

    def _blank(key: str) -> dict:
        return dict(
            key=key,
            project_ids=set(),
            activities=0,
            proj_vals=[],
            eff_vals=[],
            overdue=0,
            without_validation=0,
        )

    for p in projects:
        pm = metrics.get(p.id)
        if pm is None:
            continue
        acts = [a for a in p.activities if visible_activity_ids is None or a.id in visible_activity_ids]
        if visible_activity_ids is not None and not acts and p.activities:
            continue

        total_projects += 1
        # Peso 2026 y weighted_executed_pct se suman una sola vez por proyecto
        project_w26_vals.append(float(p.weight_2026) if p.weight_2026 is not None else None)
        project_weighted_exec_vals.append(pm.weighted_executed_pct)
        t = by_type.setdefault(p.plan_type, _blank(p.plan_type))
        t["project_ids"].add(p.id)

        for a in acts:
            am = pm.activities.get(a.id)
            if am is None:
                continue
            total_activities += 1
            t["activities"] += 1
            t["proj_vals"].append(am.projected_progress)
            t["eff_vals"].append(am.effective_progress)
            all_proj_vals.append(am.projected_progress)
            all_eff_vals.append(am.effective_progress)

            sub_key = (a.dnri_subdirection or "").strip() or "(Sin subdirección)"
            s = by_sub.setdefault(sub_key, _blank(sub_key))
            s["project_ids"].add(p.id)
            s["activities"] += 1
            s["proj_vals"].append(am.projected_progress)
            s["eff_vals"].append(am.effective_progress)

            if am.is_overdue:
                overdue_activities += 1
                t["overdue"] += 1
                s["overdue"] += 1

            has_val = bool((a.validation_status or "").strip())
            if has_val:
                with_validation += 1
            else:
                without_validation += 1
                t["without_validation"] += 1
                s["without_validation"] += 1

            mn = am.month_number
            if mn and 1 <= mn <= 12:
                month_rows[mn]["activities"] += 1
                month_rows[mn]["proj_vals"].append(am.projected_progress)
                month_rows[mn]["eff_vals"].append(am.effective_progress)

    def _to_item(bucket: dict) -> dict:
        return dict(
            key=bucket["key"],
            projects=len(bucket["project_ids"]),
            activities=bucket["activities"],
            projected_progress=_sum_optional(bucket["proj_vals"]),
            effective_progress=_sum_optional(bucket["eff_vals"]),
            overdue=bucket["overdue"],
            without_validation=bucket["without_validation"],
        )

    type_items = [_to_item(b) for b in by_type.values()]
    sub_items = sorted((_to_item(b) for b in by_sub.values()), key=lambda x: x["key"].lower())

    has_any_proj = any(v is not None for v in all_proj_vals)
    has_any_eff = any(v is not None for v in all_eff_vals)
    cum_p = 0.0
    cum_e = 0.0
    month_items = []
    for m in range(1, 13):
        row = month_rows[m]
        p_val = _sum_optional(row["proj_vals"])
        e_val = _sum_optional(row["eff_vals"])
        if p_val is not None:
            cum_p += p_val
        if e_val is not None:
            cum_e += e_val
        month_items.append(
            dict(
                month=m,
                activities=row["activities"],
                projected_progress=p_val,
                effective_progress=e_val,
                cumulative_projected=cum_p if has_any_proj else None,
                cumulative_effective=cum_e if has_any_eff else None,
            )
        )

    total_w26 = _sum_optional(project_w26_vals)
    total_we = _sum_optional(project_weighted_exec_vals)
    weighted_ratio: Optional[float] = (
        (total_we / total_w26)
        if (total_we is not None and total_w26 is not None and total_w26 > EPS)
        else None
    )

    return dict(
        projected_progress=_sum_optional(all_proj_vals),
        effective_progress=_sum_optional(all_eff_vals),
        total_weight_2026=total_w26,
        total_weighted_executed=total_we,
        weighted_progress_ratio=weighted_ratio,
        total_projects=total_projects,
        total_activities=total_activities,
        overdue_activities=overdue_activities,
        without_validation=without_validation,
        with_validation=with_validation,
        by_subdirection=sub_items,
        by_month=month_items,
        by_plan_type=type_items,
    )


def snapshot_values(
    projects: Sequence[WorkPlanProject], metrics: Dict[int, ProjectMetrics]
) -> List[Tuple[WorkPlanActivity, ActivityMetrics]]:
    rows: List[Tuple[WorkPlanActivity, ActivityMetrics]] = []
    for p in projects:
        pm = metrics.get(p.id)
        if not pm:
            continue
        for a in p.activities:
            am = pm.activities.get(a.id)
            if am is not None:
                rows.append((a, am))
    return rows
