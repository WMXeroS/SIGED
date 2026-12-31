"""
Router del módulo «Plan de Trabajo 2026» (independiente de la bitácora semanal `activities`).

Expone únicamente los campos y valores reales almacenados en PostgreSQL, usando
`subdirection` (`work_plan_activities.dnri_subdirection`) como filtro real.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime
import re
import unicodedata
from typing import Dict, List, Optional, Sequence, Set, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.api.deps import get_current_user, has_permission, require_permission
from app.core.database import get_db
from app.models.user import User
from app.models.work_plan import (
    WorkPlanActivity,
    WorkPlanAssignment,
    WorkPlanCategory,
    WorkPlanProject,
    WorkPlanSnapshot,
)
from app.schemas.work_plan import (
    PlanType,
    WorkPlanActivityCreate,
    WorkPlanActivityRead,
    WorkPlanActivityUpdate,
    WorkPlanAssignmentPayload,
    WorkPlanAssignmentRead,
    WorkPlanBreakdownItem,
    WorkPlanCategoryCreate,
    WorkPlanCategoryRead,
    WorkPlanCategoryUpdate,
    WorkPlanMonthItem,
    WorkPlanPermissions,
    WorkPlanProjectCreate,
    WorkPlanProjectRead,
    WorkPlanProjectUpdate,
    WorkPlanResponsibleOption,
    WorkPlanSnapshotCreate,
    WorkPlanSnapshotPeriod,
    WorkPlanSnapshotRead,
    WorkPlanSnapshotResult,
    WorkPlanSubdirectionOption,
    WorkPlanSummary,
)
from app.services.work_plan_metrics import (
    ActivityMetrics,
    ProjectMetrics,
    compute_all,
    snapshot_values,
    summarize,
)

router = APIRouter(prefix="/api/work-plan", tags=["Plan de Trabajo 2026"])

EMPTY_FILTER_TOKEN = "__empty__"
PERSON_ASSIGNMENT_TYPES = ("responsable", "coordinador", "responsable_corte")


# --------------------------------------------------------------- utilidades
def _norm_text(value: Optional[str]) -> str:
    if not value:
        return ""
    decomposed = unicodedata.normalize("NFKD", value)
    ascii_only = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", ascii_only).strip().lower()


def _round_opt(value: Optional[float], digits: int = 6) -> Optional[float]:
    if value is None:
        return None
    return round(float(value), digits)


def _clean_opt_str(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    s = value.strip()
    return s if s else None


def _can_edit_work_plan(user: User) -> bool:
    if user.profile == "admin":
        return True
    return has_permission(user, "viewGlobalDashboard") and (
        has_permission(user, "createActivities") or has_permission(user, "editOwnActivities")
    )


def _can_validate_work_plan(user: User) -> bool:
    if user.profile == "admin":
        return True
    return has_permission(user, "gradeActivities")


def _can_delete_work_plan(user: User) -> bool:
    if user.profile == "admin":
        return True
    return has_permission(user, "viewGlobalDashboard") and has_permission(user, "deleteActivities")


def _can_manage_categories(user: User) -> bool:
    if user.profile == "admin":
        return True
    return has_permission(user, "manageCatalogs")


def _require_work_plan_editor(current_user: User = Depends(get_current_user)) -> User:
    if not _can_edit_work_plan(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para crear o editar registros del Plan de Trabajo.",
        )
    return current_user


def _require_work_plan_deleter(current_user: User = Depends(get_current_user)) -> User:
    if not _can_delete_work_plan(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permisos para eliminar registros del Plan de Trabajo.",
        )
    return current_user


def _load_plan_projects(
    db: Session,
    plan_year: int,
    plan_type: Optional[str] = None,
) -> List[WorkPlanProject]:
    stmt = (
        select(WorkPlanProject)
        .options(
            joinedload(WorkPlanProject.category).joinedload(WorkPlanCategory.parent),
            selectinload(WorkPlanProject.activities)
            .selectinload(WorkPlanActivity.assignments)
            .joinedload(WorkPlanAssignment.user),
        )
        .where(WorkPlanProject.plan_year == plan_year)
    )
    if plan_type:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)
    stmt = stmt.order_by(
        WorkPlanProject.plan_type.asc(),
        WorkPlanProject.item_number.asc().nullslast(),
        WorkPlanProject.id.asc(),
    )
    return list(db.scalars(stmt).unique().all())


def _resolve_category_ids(db: Session, category_id: Optional[int]) -> Optional[Set[int]]:
    if category_id is None:
        return None
    child_ids = db.scalars(
        select(WorkPlanCategory.id).where(WorkPlanCategory.parent_id == category_id)
    ).all()
    return {category_id, *child_ids}


def _filter_projects_and_activities(
    projects: Sequence[WorkPlanProject],
    subdirection: Optional[str] = None,
    category_ids: Optional[Set[int]] = None,
    validation_status: Optional[str] = None,
    responsible: Optional[str] = None,
    user_id: Optional[int] = None,
    search: Optional[str] = None,
) -> Tuple[List[WorkPlanProject], Set[int]]:
    sub_raw = (subdirection or "").strip()
    sub_filter_empty = sub_raw == EMPTY_FILTER_TOKEN
    sub_clean = "" if (sub_raw.lower() in ("", "todos", "all") or sub_filter_empty) else _norm_text(sub_raw)

    val_raw = (validation_status or "").strip()
    val_filter_empty = val_raw == EMPTY_FILTER_TOKEN
    val_clean = "" if (val_raw.lower() in ("", "todos", "all") or val_filter_empty) else _norm_text(val_raw)

    resp_clean = _norm_text(responsible)
    resp_user_id: Optional[int] = None
    if responsible and responsible.strip().isdigit():
        resp_user_id = int(responsible.strip())

    search_clean = _norm_text(search)
    has_activity_filter = bool(
        sub_filter_empty
        or sub_clean
        or val_filter_empty
        or val_clean
        or resp_clean
        or user_id is not None
        or search_clean
    )

    matched_projects: List[WorkPlanProject] = []
    visible_activity_ids: Set[int] = set()

    for p in projects:
        if category_ids is not None and p.category_id not in category_ids:
            continue

        cat_name = p.category.name if p.category else ""
        parent_cat_name = p.category.parent.name if (p.category and p.category.parent) else ""
        project_text_blob = _norm_text(f"{p.item_number or ''} {p.name} {cat_name} {parent_cat_name}")
        project_matches_search = bool(search_clean and search_clean in project_text_blob)

        matched_acts: List[WorkPlanActivity] = []
        for a in p.activities:
            act_sub_norm = _norm_text(a.dnri_subdirection)
            if sub_filter_empty and act_sub_norm != "":
                continue
            if sub_clean and act_sub_norm != sub_clean:
                continue

            act_val_norm = _norm_text(a.validation_status)
            if val_filter_empty and act_val_norm != "":
                continue
            if val_clean and act_val_norm != val_clean:
                continue

            person_asgs = [
                asg for asg in a.assignments if asg.assignment_type in PERSON_ASSIGNMENT_TYPES
            ]

            if user_id is not None:
                if not any(asg.user_id == user_id for asg in person_asgs):
                    continue

            if resp_clean:
                asg_match = any(
                    (resp_user_id is not None and asg.user_id == resp_user_id)
                    or (resp_clean in _norm_text(asg.person_name))
                    or (asg.user and resp_clean in _norm_text(asg.user.full_name))
                    for asg in person_asgs
                )
                if not asg_match:
                    continue

            if search_clean and not project_matches_search:
                asg_names = " ".join(asg.person_name for asg in a.assignments)
                act_blob = _norm_text(
                    f"{a.description} {a.expected_product or ''} {a.dnri_subdirection or ''} "
                    f"{a.responsible_area or ''} {a.interacting_area or ''} "
                    f"{a.required_resource or ''} {a.responsible_role or ''} "
                    f"{a.coordinator_role or ''} {a.validation_status or ''} {asg_names}"
                )
                if search_clean not in act_blob:
                    continue

            matched_acts.append(a)

        if matched_acts:
            matched_projects.append(p)
            visible_activity_ids.update(a.id for a in matched_acts)
        elif not p.activities and not has_activity_filter:
            matched_projects.append(p)

    return matched_projects, visible_activity_ids


def _serialize_assignment(asg: WorkPlanAssignment) -> WorkPlanAssignmentRead:
    return WorkPlanAssignmentRead(
        id=asg.id,
        activity_id=asg.activity_id,
        user_id=asg.user_id,
        person_name=asg.person_name,
        role_title=asg.role_title,
        assignment_type=asg.assignment_type,  # type: ignore[arg-type]
        user_full_name=asg.user.full_name if asg.user else None,
    )


def _serialize_activity(act: WorkPlanActivity, am: Optional[ActivityMetrics]) -> WorkPlanActivityRead:
    return WorkPlanActivityRead(
        id=act.id,
        project_id=act.project_id,
        description=act.description,
        expected_product=act.expected_product,
        working_days=act.working_days,
        start_date=act.start_date,
        end_date=act.end_date,
        dnri_subdirection=act.dnri_subdirection,
        responsible_area=act.responsible_area,
        interacting_area=act.interacting_area,
        required_resource=act.required_resource,
        project_weight_pct=act.project_weight_pct,
        target_pct_2025=act.target_pct_2025,
        target_pct_2026=act.target_pct_2026,
        executed_pct_2026=act.executed_pct_2026,
        validation_status=act.validation_status,
        cutoff_date=act.cutoff_date,
        sort_order=act.sort_order,
        nro_dias=act.nro_dias,
        nro_meses=act.nro_meses,
        dias_fecha_limite=act.dias_fecha_limite,
        total_target_pct_2025=act.total_target_pct_2025,
        weighted_executed_pct=act.weighted_executed_pct,
        mes=act.mes,
        avance_proyectado=act.avance_proyectado,
        avance_efectivo=act.avance_efectivo,
        responsible_role=act.responsible_role,
        coordinator_role=act.coordinator_role,
        created_at=act.created_at,
        updated_at=act.updated_at,
        assignments=[_serialize_assignment(a) for a in (act.assignments or [])],
        total_days=am.total_days if am else None,
        total_months=am.total_months if am else None,
        days_remaining=am.days_remaining if am else None,
        month_number=am.month_number if am else None,
        projected_progress=_round_opt(am.projected_progress) if am else None,
        effective_progress=_round_opt(am.effective_progress) if am else None,
        is_overdue=am.is_overdue if am else False,
    )


def _serialize_project(
    project: WorkPlanProject,
    pm: ProjectMetrics,
    visible_activity_ids: Optional[Set[int]] = None,
) -> WorkPlanProjectRead:
    acts = [
        a for a in (project.activities or [])
        if visible_activity_ids is None or a.id in visible_activity_ids
    ]
    serialized_acts = [_serialize_activity(a, pm.activities.get(a.id)) for a in acts]

    if visible_activity_ids is not None and len(acts) != len(project.activities or []):
        proj_vals = [a.projected_progress for a in serialized_acts if a.projected_progress is not None]
        eff_vals = [a.effective_progress for a in serialized_acts if a.effective_progress is not None]
        proj_prog: Optional[float] = sum(proj_vals) if proj_vals else None
        eff_prog: Optional[float] = sum(eff_vals) if eff_vals else None
        overdue_cnt = sum(1 for a in serialized_acts if a.is_overdue)
        starts = [a.start_date for a in acts if a.start_date]
        ends = [a.end_date for a in acts if a.end_date]
        start_d = min(starts) if starts else None
        end_d = max(ends) if ends else None
    else:
        proj_prog = pm.projected_progress
        eff_prog = pm.effective_progress
        overdue_cnt = pm.overdue_count
        start_d = pm.start_date
        end_d = pm.end_date

    cat = project.category
    parent_cat = cat.parent if cat else None

    return WorkPlanProjectRead(
        id=project.id,
        plan_year=project.plan_year,
        plan_type=project.plan_type,  # type: ignore[arg-type]
        item_number=project.item_number,
        category_id=project.category_id,
        category_name=cat.name if cat else None,
        parent_category_id=parent_cat.id if parent_cat else None,
        parent_category_name=parent_cat.name if parent_cat else None,
        name=project.name,
        weight_total=project.weight_total,
        weight_2025=project.weight_2025,
        weight_2026=project.weight_2026,
        sheet_factor=project.sheet_factor,
        alert_flag=project.alert_flag,
        created_at=project.created_at,
        updated_at=project.updated_at,
        activities=serialized_acts,
        projected_progress=_round_opt(proj_prog),
        effective_progress=_round_opt(eff_prog),
        weighted_executed_pct=_round_opt(pm.weighted_executed_pct),
        executed_ratio=_round_opt(pm.executed_ratio),
        start_date=start_d,
        end_date=end_d,
        activity_count=len(serialized_acts),
        overdue_count=overdue_cnt,
    )


def _sync_assignments(
    db: Session,
    activity: WorkPlanActivity,
    items: Sequence[WorkPlanAssignmentPayload],
) -> None:
    user_ids = {item.user_id for item in items if item.user_id is not None}
    valid_user_ids: Set[int] = set()
    if user_ids:
        valid_user_ids = set(db.scalars(select(User.id).where(User.id.in_(user_ids))).all())
        missing = user_ids - valid_user_ids
        if missing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Usuario(s) asignado(s) no encontrados: {sorted(missing)}.",
            )

    activity.assignments.clear()
    db.flush()
    for item in items:
        clean_name = item.person_name.strip()
        if not clean_name:
            continue
        activity.assignments.append(
            WorkPlanAssignment(
                user_id=item.user_id if item.user_id in valid_user_ids else None,
                person_name=clean_name[:150],
                role_title=(item.role_title.strip()[:150] if item.role_title else None),
                assignment_type=item.assignment_type,
            )
        )


def _compute_single_project(
    db: Session,
    project_id: int,
    today: Optional[date] = None,
) -> Tuple[WorkPlanProject, ProjectMetrics]:
    project = db.scalar(
        select(WorkPlanProject)
        .options(
            joinedload(WorkPlanProject.category).joinedload(WorkPlanCategory.parent),
            selectinload(WorkPlanProject.activities)
            .selectinload(WorkPlanActivity.assignments)
            .joinedload(WorkPlanAssignment.user),
        )
        .where(WorkPlanProject.id == project_id)
    )
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")
    ref_day = today or date.today()
    metrics = compute_all([project], ref_day)[project.id]
    return project, metrics


# ------------------------------------------------------------ permisos/meta
@router.get("/permissions", response_model=WorkPlanPermissions)
def get_work_plan_permissions(
    current_user: User = Depends(get_current_user),
) -> WorkPlanPermissions:
    return WorkPlanPermissions(
        can_edit=_can_edit_work_plan(current_user),
        can_validate=_can_validate_work_plan(current_user),
        can_delete=_can_delete_work_plan(current_user),
        can_manage_categories=_can_manage_categories(current_user),
        can_snapshot=_can_edit_work_plan(current_user),
        scope="global" if has_permission(current_user, "viewGlobalDashboard") else "readonly",
    )


@router.get("/subdirections", response_model=List[WorkPlanSubdirectionOption])
def list_subdirections(
    plan_year: int = Query(default=2026, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanSubdirectionOption]:
    stmt = (
        select(WorkPlanActivity.dnri_subdirection, func.count(WorkPlanActivity.id))
        .join(WorkPlanProject, WorkPlanActivity.project_id == WorkPlanProject.id)
        .where(WorkPlanProject.plan_year == plan_year)
        .group_by(WorkPlanActivity.dnri_subdirection)
    )
    if plan_type:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)

    options: List[WorkPlanSubdirectionOption] = []
    for raw_sub, cnt in db.execute(stmt).all():
        clean = (raw_sub or "").strip()
        if not clean:
            continue
        options.append(WorkPlanSubdirectionOption(value=clean, activity_count=int(cnt)))
    options.sort(key=lambda o: _norm_text(o.value))
    return options


@router.get("/validations", response_model=List[str])
def list_validation_values(
    plan_year: int = Query(default=2026, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[str]:
    stmt = (
        select(WorkPlanActivity.validation_status)
        .distinct()
        .join(WorkPlanProject, WorkPlanActivity.project_id == WorkPlanProject.id)
        .where(WorkPlanProject.plan_year == plan_year)
    )
    if plan_type:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)
    values = sorted({(v or "").strip() for v in db.scalars(stmt).all() if (v or "").strip()})
    return values


@router.get("/responsibles", response_model=List[WorkPlanResponsibleOption])
def list_responsibles(
    plan_year: int = Query(default=2026, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanResponsibleOption]:
    stmt = (
        select(WorkPlanAssignment)
        .join(WorkPlanActivity, WorkPlanAssignment.activity_id == WorkPlanActivity.id)
        .join(WorkPlanProject, WorkPlanActivity.project_id == WorkPlanProject.id)
        .where(WorkPlanProject.plan_year == plan_year)
    )
    if plan_type:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)

    grouped: Dict[str, dict] = {}
    for asg in db.scalars(stmt).all():
        if asg.assignment_type not in PERSON_ASSIGNMENT_TYPES:
            continue
        key = _norm_text(asg.person_name)
        if not key:
            continue
        entry = grouped.setdefault(
            key,
            {
                "person_name": asg.person_name.strip(),
                "user_id": asg.user_id,
                "types": set(),
                "activities": set(),
            },
        )
        if entry["user_id"] is None and asg.user_id is not None:
            entry["user_id"] = asg.user_id
        entry["types"].add(asg.assignment_type)
        entry["activities"].add(asg.activity_id)

    result = [
        WorkPlanResponsibleOption(
            person_name=item["person_name"],
            user_id=item["user_id"],
            assignment_types=sorted(item["types"]),
            activity_count=len(item["activities"]),
        )
        for item in grouped.values()
    ]
    result.sort(key=lambda r: _norm_text(r.person_name))
    return result


# ------------------------------------------------------------------ summary
@router.get("/summary", response_model=WorkPlanSummary)
def get_work_plan_summary(
    plan_year: int = Query(default=2026, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    subdirection: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    validation_status: Optional[str] = Query(default=None),
    responsible: Optional[str] = Query(default=None),
    user_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> WorkPlanSummary:
    ref_day = as_of or date.today()
    all_projects = _load_plan_projects(db, plan_year=plan_year, plan_type=plan_type)
    all_metrics = compute_all(all_projects, ref_day)

    category_ids = _resolve_category_ids(db, category_id)
    filtered_projects, visible_act_ids = _filter_projects_and_activities(
        all_projects,
        subdirection=subdirection,
        category_ids=category_ids,
        validation_status=validation_status,
        responsible=responsible,
        user_id=user_id,
        search=search,
    )

    summary = summarize(
        projects=filtered_projects,
        metrics=all_metrics,
        visible_activity_ids=visible_act_ids,
    )

    return WorkPlanSummary(
        plan_year=plan_year,
        plan_type=plan_type,
        as_of=ref_day,
        projected_progress=_round_opt(summary["projected_progress"]),
        effective_progress=_round_opt(summary["effective_progress"]),
        total_weight_2026=_round_opt(summary["total_weight_2026"]),
        total_weighted_executed=_round_opt(summary["total_weighted_executed"]),
        weighted_progress_ratio=_round_opt(summary["weighted_progress_ratio"]),
        total_projects=summary["total_projects"],
        total_activities=summary["total_activities"],
        overdue_activities=summary["overdue_activities"],
        without_validation=summary["without_validation"],
        with_validation=summary["with_validation"],
        by_subdirection=[
            WorkPlanBreakdownItem(
                key=item["key"],
                projects=item["projects"],
                activities=item["activities"],
                projected_progress=_round_opt(item["projected_progress"]),
                effective_progress=_round_opt(item["effective_progress"]),
                overdue=item["overdue"],
                without_validation=item["without_validation"],
            )
            for item in summary["by_subdirection"]
        ],
        by_month=[
            WorkPlanMonthItem(
                month=item["month"],
                activities=item["activities"],
                projected_progress=_round_opt(item["projected_progress"]),
                effective_progress=_round_opt(item["effective_progress"]),
                cumulative_projected=_round_opt(item["cumulative_projected"]),
                cumulative_effective=_round_opt(item["cumulative_effective"]),
            )
            for item in summary["by_month"]
        ],
        by_plan_type=[
            WorkPlanBreakdownItem(
                key=item["key"],
                projects=item["projects"],
                activities=item["activities"],
                projected_progress=_round_opt(item["projected_progress"]),
                effective_progress=_round_opt(item["effective_progress"]),
                overdue=item["overdue"],
                without_validation=item["without_validation"],
            )
            for item in summary["by_plan_type"]
        ],
    )


# --------------------------------------------------------------- categorías
@router.get("/categories", response_model=List[WorkPlanCategoryRead])
def list_categories(
    tree: bool = Query(default=False),
    plan_year: Optional[int] = Query(default=None, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanCategoryRead]:
    cats = list(
        db.scalars(
            select(WorkPlanCategory).order_by(
                WorkPlanCategory.parent_id.asc().nullsfirst(),
                WorkPlanCategory.sort_order.asc(),
                WorkPlanCategory.id.asc(),
            )
        ).all()
    )

    proj_stmt = select(WorkPlanProject.category_id, func.count(WorkPlanProject.id)).group_by(
        WorkPlanProject.category_id
    )
    if plan_year is not None:
        proj_stmt = proj_stmt.where(WorkPlanProject.plan_year == plan_year)
    if plan_type is not None:
        proj_stmt = proj_stmt.where(WorkPlanProject.plan_type == plan_type)
    counts = {row[0]: int(row[1]) for row in db.execute(proj_stmt).all() if row[0] is not None}

    by_id: Dict[int, WorkPlanCategoryRead] = {}
    for c in cats:
        by_id[c.id] = WorkPlanCategoryRead(
            id=c.id,
            name=c.name,
            parent_id=c.parent_id,
            sort_order=c.sort_order,
            level=2 if c.parent_id is not None else 1,
            project_count=counts.get(c.id, 0),
            created_at=c.created_at,
            children=[],
        )

    if not tree:
        return list(by_id.values())

    roots: List[WorkPlanCategoryRead] = []
    for node in by_id.values():
        if node.parent_id and node.parent_id in by_id:
            by_id[node.parent_id].children.append(node)
        else:
            roots.append(node)
    return roots


@router.post("/categories", response_model=WorkPlanCategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: WorkPlanCategoryCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> WorkPlanCategoryRead:
    clean_name = payload.name.strip()
    if payload.parent_id is not None:
        parent = db.get(WorkPlanCategory, payload.parent_id)
        if parent is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría padre no encontrada.")
        if parent.parent_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Solo se admiten dos niveles de jerarquía.",
            )

    dup = db.scalar(
        select(WorkPlanCategory).where(
            func.lower(WorkPlanCategory.name) == clean_name.lower(),
            WorkPlanCategory.parent_id == payload.parent_id,
        )
    )
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Ya existe la categoría '{clean_name}' en ese nivel.",
        )

    cat = WorkPlanCategory(name=clean_name, parent_id=payload.parent_id, sort_order=payload.sort_order)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return WorkPlanCategoryRead(
        id=cat.id,
        name=cat.name,
        parent_id=cat.parent_id,
        sort_order=cat.sort_order,
        level=2 if cat.parent_id is not None else 1,
        project_count=0,
        created_at=cat.created_at,
        children=[],
    )


@router.put("/categories/{category_id}", response_model=WorkPlanCategoryRead)
def update_category(
    category_id: int,
    payload: WorkPlanCategoryUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> WorkPlanCategoryRead:
    cat = db.get(WorkPlanCategory, category_id)
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    if payload.clear_parent:
        cat.parent_id = None
    elif payload.parent_id is not None:
        if payload.parent_id == category_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Una categoría no puede ser padre de sí misma.",
            )
        if db.get(WorkPlanCategory, payload.parent_id) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría padre no encontrada.")
        cat.parent_id = payload.parent_id

    if payload.name is not None:
        clean_name = payload.name.strip()
        dup = db.scalar(
            select(WorkPlanCategory).where(
                func.lower(WorkPlanCategory.name) == clean_name.lower(),
                WorkPlanCategory.parent_id == cat.parent_id,
                WorkPlanCategory.id != category_id,
            )
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe la categoría '{clean_name}' en ese nivel.",
            )
        cat.name = clean_name

    if payload.sort_order is not None:
        cat.sort_order = payload.sort_order

    db.commit()
    db.refresh(cat)
    proj_count = int(
        db.scalar(select(func.count(WorkPlanProject.id)).where(WorkPlanProject.category_id == cat.id)) or 0
    )
    return WorkPlanCategoryRead(
        id=cat.id,
        name=cat.name,
        parent_id=cat.parent_id,
        sort_order=cat.sort_order,
        level=2 if cat.parent_id is not None else 1,
        project_count=proj_count,
        created_at=cat.created_at,
        children=[],
    )


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> None:
    cat = db.get(WorkPlanCategory, category_id)
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")
    db.delete(cat)
    db.commit()


# ---------------------------------------------------------------- proyectos
@router.get("/projects", response_model=List[WorkPlanProjectRead])
def list_projects(
    plan_year: int = Query(default=2026, ge=2000, le=2100),
    plan_type: Optional[PlanType] = Query(default=None),
    subdirection: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    validation_status: Optional[str] = Query(default=None),
    responsible: Optional[str] = Query(default=None),
    user_id: Optional[int] = Query(default=None),
    search: Optional[str] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanProjectRead]:
    ref_day = as_of or date.today()
    all_projects = _load_plan_projects(db, plan_year=plan_year, plan_type=plan_type)
    all_metrics = compute_all(all_projects, ref_day)

    category_ids = _resolve_category_ids(db, category_id)
    filtered_projects, visible_act_ids = _filter_projects_and_activities(
        all_projects,
        subdirection=subdirection,
        category_ids=category_ids,
        validation_status=validation_status,
        responsible=responsible,
        user_id=user_id,
        search=search,
    )

    return [
        _serialize_project(p, all_metrics[p.id], visible_activity_ids=visible_act_ids)
        for p in filtered_projects
    ]


@router.post("/projects", response_model=WorkPlanProjectRead, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: WorkPlanProjectCreate,
    db: Session = Depends(get_db),
    _editor: User = Depends(_require_work_plan_editor),
) -> WorkPlanProjectRead:
    if payload.category_id is not None and db.get(WorkPlanCategory, payload.category_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")

    project = WorkPlanProject(
        plan_year=payload.plan_year,
        plan_type=payload.plan_type,
        item_number=payload.item_number,
        category_id=payload.category_id,
        name=payload.name.strip(),
        weight_total=payload.weight_total,
        weight_2025=payload.weight_2025,
        weight_2026=payload.weight_2026,
        sheet_factor=payload.sheet_factor,
        alert_flag=_clean_opt_str(payload.alert_flag),
    )
    db.add(project)
    db.commit()

    loaded, pm = _compute_single_project(db, project.id)
    return _serialize_project(loaded, pm)


@router.put("/projects/{project_id}", response_model=WorkPlanProjectRead)
def update_project(
    project_id: int,
    payload: WorkPlanProjectUpdate,
    db: Session = Depends(get_db),
    _editor: User = Depends(_require_work_plan_editor),
) -> WorkPlanProjectRead:
    project = db.get(WorkPlanProject, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")

    fields_set = payload.model_fields_set
    if "plan_year" in fields_set and payload.plan_year is not None:
        project.plan_year = payload.plan_year
    if "plan_type" in fields_set and payload.plan_type is not None:
        project.plan_type = payload.plan_type
    if "item_number" in fields_set:
        project.item_number = payload.item_number
    if payload.clear_category:
        project.category_id = None
    elif "category_id" in fields_set:
        if payload.category_id is not None and db.get(WorkPlanCategory, payload.category_id) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría no encontrada.")
        project.category_id = payload.category_id
    if "name" in fields_set and payload.name is not None:
        project.name = payload.name.strip()
    if "weight_total" in fields_set:
        project.weight_total = payload.weight_total
    if "weight_2025" in fields_set:
        project.weight_2025 = payload.weight_2025
    if "weight_2026" in fields_set:
        project.weight_2026 = payload.weight_2026
    if "sheet_factor" in fields_set:
        project.sheet_factor = payload.sheet_factor
    if payload.clear_alert_flag:
        project.alert_flag = None
    elif "alert_flag" in fields_set:
        project.alert_flag = _clean_opt_str(payload.alert_flag)

    project.updated_at = datetime.now()
    db.commit()

    loaded, pm = _compute_single_project(db, project.id)
    return _serialize_project(loaded, pm)


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    _deleter: User = Depends(_require_work_plan_deleter),
) -> None:
    project = db.get(WorkPlanProject, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")
    db.delete(project)
    db.commit()


# -------------------------------------------------------------- actividades
@router.post("/activities", response_model=WorkPlanActivityRead, status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: WorkPlanActivityCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(_require_work_plan_editor),
) -> WorkPlanActivityRead:
    if db.get(WorkPlanProject, payload.project_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto no encontrado.")

    val_clean = _clean_opt_str(payload.validation_status)
    if val_clean is not None and not _can_validate_work_plan(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No tiene permiso para establecer el estado de validación (gradeActivities).",
        )

    activity = WorkPlanActivity(
        project_id=payload.project_id,
        description=payload.description.strip(),
        expected_product=_clean_opt_str(payload.expected_product),
        working_days=payload.working_days,
        start_date=payload.start_date,
        end_date=payload.end_date,
        dnri_subdirection=_clean_opt_str(payload.dnri_subdirection),
        responsible_area=_clean_opt_str(payload.responsible_area),
        interacting_area=_clean_opt_str(payload.interacting_area),
        required_resource=_clean_opt_str(payload.required_resource),
        project_weight_pct=payload.project_weight_pct,
        target_pct_2025=payload.target_pct_2025,
        target_pct_2026=payload.target_pct_2026,
        executed_pct_2026=payload.executed_pct_2026,
        validation_status=val_clean,
        cutoff_date=payload.cutoff_date,
        sort_order=payload.sort_order,
        nro_dias=payload.nro_dias,
        nro_meses=payload.nro_meses,
        dias_fecha_limite=payload.dias_fecha_limite,
        total_target_pct_2025=payload.total_target_pct_2025,
        weighted_executed_pct=payload.weighted_executed_pct,
        mes=payload.mes,
        avance_proyectado=payload.avance_proyectado,
        avance_efectivo=payload.avance_efectivo,
        responsible_role=_clean_opt_str(payload.responsible_role),
        coordinator_role=_clean_opt_str(payload.coordinator_role),
    )
    db.add(activity)
    db.flush()

    if payload.assignments:
        _sync_assignments(db, activity, payload.assignments)

    db.commit()

    loaded_project, pm = _compute_single_project(db, activity.project_id)
    loaded_act = next(a for a in loaded_project.activities if a.id == activity.id)
    return _serialize_activity(loaded_act, pm.activities.get(loaded_act.id))


@router.put("/activities/{activity_id}", response_model=WorkPlanActivityRead)
def update_activity(
    activity_id: int,
    payload: WorkPlanActivityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(_require_work_plan_editor),
) -> WorkPlanActivityRead:
    activity = db.scalar(
        select(WorkPlanActivity)
        .options(selectinload(WorkPlanActivity.assignments))
        .where(WorkPlanActivity.id == activity_id)
    )
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")

    fields_set = payload.model_fields_set

    if "project_id" in fields_set and payload.project_id is not None and payload.project_id != activity.project_id:
        if db.get(WorkPlanProject, payload.project_id) is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proyecto destino no encontrado.")
        activity.project_id = payload.project_id

    if "validation_status" in fields_set:
        next_val = _clean_opt_str(payload.validation_status)
        if next_val != activity.validation_status and not _can_validate_work_plan(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tiene permiso para cambiar el estado de validación (gradeActivities).",
            )
        activity.validation_status = next_val

    if "description" in fields_set and payload.description is not None:
        activity.description = payload.description.strip()
    if "expected_product" in fields_set:
        activity.expected_product = _clean_opt_str(payload.expected_product)
    if "working_days" in fields_set:
        activity.working_days = payload.working_days
    if "start_date" in fields_set:
        activity.start_date = payload.start_date
    if "end_date" in fields_set:
        activity.end_date = payload.end_date
    if "dnri_subdirection" in fields_set:
        activity.dnri_subdirection = _clean_opt_str(payload.dnri_subdirection)
    if "responsible_area" in fields_set:
        activity.responsible_area = _clean_opt_str(payload.responsible_area)
    if "interacting_area" in fields_set:
        activity.interacting_area = _clean_opt_str(payload.interacting_area)
    if "required_resource" in fields_set:
        activity.required_resource = _clean_opt_str(payload.required_resource)
    if "project_weight_pct" in fields_set:
        activity.project_weight_pct = payload.project_weight_pct
    if "target_pct_2025" in fields_set:
        activity.target_pct_2025 = payload.target_pct_2025
    if "target_pct_2026" in fields_set:
        activity.target_pct_2026 = payload.target_pct_2026
    if "executed_pct_2026" in fields_set:
        activity.executed_pct_2026 = payload.executed_pct_2026
    if "cutoff_date" in fields_set:
        activity.cutoff_date = payload.cutoff_date
    if "sort_order" in fields_set and payload.sort_order is not None:
        activity.sort_order = payload.sort_order
    if "nro_dias" in fields_set:
        activity.nro_dias = payload.nro_dias
    if "nro_meses" in fields_set:
        activity.nro_meses = payload.nro_meses
    if "dias_fecha_limite" in fields_set:
        activity.dias_fecha_limite = payload.dias_fecha_limite
    if "total_target_pct_2025" in fields_set:
        activity.total_target_pct_2025 = payload.total_target_pct_2025
    if "weighted_executed_pct" in fields_set:
        activity.weighted_executed_pct = payload.weighted_executed_pct
    if "mes" in fields_set:
        activity.mes = payload.mes
    if "avance_proyectado" in fields_set:
        activity.avance_proyectado = payload.avance_proyectado
    if "avance_efectivo" in fields_set:
        activity.avance_efectivo = payload.avance_efectivo
    if "responsible_role" in fields_set:
        activity.responsible_role = _clean_opt_str(payload.responsible_role)
    if "coordinator_role" in fields_set:
        activity.coordinator_role = _clean_opt_str(payload.coordinator_role)

    if payload.assignments is not None:
        _sync_assignments(db, activity, payload.assignments)

    activity.updated_at = datetime.now()
    db.commit()

    loaded_project, pm = _compute_single_project(db, activity.project_id)
    loaded_act = next(a for a in loaded_project.activities if a.id == activity.id)
    return _serialize_activity(loaded_act, pm.activities.get(loaded_act.id))


@router.delete("/activities/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(
    activity_id: int,
    db: Session = Depends(get_db),
    _deleter: User = Depends(_require_work_plan_deleter),
) -> None:
    activity = db.get(WorkPlanActivity, activity_id)
    if activity is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Actividad no encontrada.")
    db.delete(activity)
    db.commit()


# ---------------------------------------------------------------- snapshots
@router.get("/snapshots", response_model=List[WorkPlanSnapshotPeriod])
def list_snapshots(
    plan_year: Optional[int] = Query(default=None, ge=2000, le=2100),
    plan_month: Optional[int] = Query(default=None, ge=1, le=12),
    plan_type: Optional[PlanType] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanSnapshotPeriod]:
    stmt = (
        select(WorkPlanSnapshot, WorkPlanProject.plan_type)
        .join(WorkPlanActivity, WorkPlanSnapshot.activity_id == WorkPlanActivity.id)
        .join(WorkPlanProject, WorkPlanActivity.project_id == WorkPlanProject.id)
    )
    if plan_year is not None:
        stmt = stmt.where(WorkPlanSnapshot.snapshot_year == plan_year)
    if plan_month is not None:
        stmt = stmt.where(WorkPlanSnapshot.snapshot_month == plan_month)
    if plan_type is not None:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)

    rows = db.execute(stmt).all()
    grouped: Dict[Tuple[int, int, str], dict] = {}
    for snap, ptype in rows:
        key = (snap.snapshot_year, snap.snapshot_month, ptype)
        bucket = grouped.setdefault(
            key,
            {
                "activities": 0,
                "projected": 0.0,
                "effective": 0.0,
                "with_validation": 0,
                "without_validation": 0,
                "created_at": snap.created_at,
            },
        )
        bucket["activities"] += 1
        bucket["projected"] += float(snap.projected_progress or 0.0)
        bucket["effective"] += float(snap.effective_progress or 0.0)
        if (snap.validation_status or "").strip():
            bucket["with_validation"] += 1
        else:
            bucket["without_validation"] += 1
        if snap.created_at and (
            bucket["created_at"] is None or snap.created_at > bucket["created_at"]
        ):
            bucket["created_at"] = snap.created_at

    return [
        WorkPlanSnapshotPeriod(
            snapshot_year=y,
            snapshot_month=m,
            plan_type=ptype,
            activities=b["activities"],
            projected_progress=round(b["projected"], 6),
            effective_progress=round(b["effective"], 6),
            with_validation=b["with_validation"],
            without_validation=b["without_validation"],
            created_at=b["created_at"],
        )
        for (y, m, ptype), b in sorted(
            grouped.items(), key=lambda kv: (-kv[0][0], -kv[0][1], kv[0][2])
        )
    ]


@router.get("/snapshots/entries", response_model=List[WorkPlanSnapshotRead])
def list_snapshot_entries(
    plan_year: Optional[int] = Query(default=None, ge=2000, le=2100),
    plan_month: Optional[int] = Query(default=None, ge=1, le=12),
    plan_type: Optional[PlanType] = Query(default=None),
    activity_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user),
) -> List[WorkPlanSnapshotRead]:
    stmt = (
        select(WorkPlanSnapshot)
        .join(WorkPlanActivity, WorkPlanSnapshot.activity_id == WorkPlanActivity.id)
        .join(WorkPlanProject, WorkPlanActivity.project_id == WorkPlanProject.id)
    )
    if plan_year is not None:
        stmt = stmt.where(WorkPlanSnapshot.snapshot_year == plan_year)
    if plan_month is not None:
        stmt = stmt.where(WorkPlanSnapshot.snapshot_month == plan_month)
    if plan_type is not None:
        stmt = stmt.where(WorkPlanProject.plan_type == plan_type)
    if activity_id is not None:
        stmt = stmt.where(WorkPlanSnapshot.activity_id == activity_id)

    stmt = stmt.order_by(
        WorkPlanSnapshot.snapshot_year.desc(),
        WorkPlanSnapshot.snapshot_month.desc(),
        WorkPlanSnapshot.activity_id.asc(),
    )
    return [WorkPlanSnapshotRead.model_validate(s) for s in db.scalars(stmt).all()]


@router.post("/snapshots", response_model=WorkPlanSnapshotResult, status_code=status.HTTP_201_CREATED)
def create_or_update_snapshot(
    payload: WorkPlanSnapshotCreate,
    db: Session = Depends(get_db),
    _editor: User = Depends(_require_work_plan_editor),
) -> WorkPlanSnapshotResult:
    all_projects = _load_plan_projects(db, plan_year=payload.plan_year, plan_type=payload.plan_type)
    if not all_projects:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No existen proyectos para el año y tipo de plan seleccionados.",
        )

    ref_day = date.today()
    all_metrics = compute_all(all_projects, ref_day)
    pairs = snapshot_values(all_projects, all_metrics)
    activity_ids = [act.id for act, _ in pairs]

    existing_map: Dict[int, WorkPlanSnapshot] = {}
    if activity_ids:
        existing_rows = db.scalars(
            select(WorkPlanSnapshot).where(
                WorkPlanSnapshot.activity_id.in_(activity_ids),
                WorkPlanSnapshot.snapshot_year == payload.plan_year,
                WorkPlanSnapshot.snapshot_month == payload.plan_month,
            )
        ).all()
        existing_map = {row.activity_id: row for row in existing_rows}

    inserted = 0
    updated = 0
    now_ts = datetime.now()
    by_type_totals: Dict[str, List[float]] = defaultdict(lambda: [0.0, 0.0])

    for act, am in pairs:
        proj_val = round(float(am.projected_progress or 0.0), 6)
        eff_val = round(float(am.effective_progress or 0.0), 6)
        st = act.validation_status
        ptype = act.project.plan_type if act.project else (payload.plan_type or "plan_trabajo")
        by_type_totals[ptype][0] += proj_val
        by_type_totals[ptype][1] += eff_val

        existing = existing_map.get(act.id)
        if existing is not None:
            existing.projected_progress = proj_val
            existing.effective_progress = eff_val
            existing.validation_status = st
            existing.created_at = now_ts
            updated += 1
        else:
            db.add(
                WorkPlanSnapshot(
                    activity_id=act.id,
                    snapshot_year=payload.plan_year,
                    snapshot_month=payload.plan_month,
                    projected_progress=proj_val,
                    effective_progress=eff_val,
                    validation_status=st,
                    created_at=now_ts,
                )
            )
            inserted += 1

    db.commit()

    n_types = max(len(by_type_totals), 1)
    total_proj = sum(v[0] for v in by_type_totals.values()) / n_types
    total_eff = sum(v[1] for v in by_type_totals.values()) / n_types

    return WorkPlanSnapshotResult(
        snapshot_year=payload.plan_year,
        snapshot_month=payload.plan_month,
        plan_type=payload.plan_type,
        inserted=inserted,
        updated=updated,
        projected_progress=round(total_proj, 6),
        effective_progress=round(total_eff, 6),
    )
