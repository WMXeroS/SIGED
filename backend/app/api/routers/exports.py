from collections import defaultdict
from datetime import datetime
from typing import Dict, List

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, has_permission, require_permission
from app.core.database import get_db
from app.models.activity import Activity, EvaluationHistory, ExportHistory
from app.models.user import User
from app.schemas.activity import ExportHistoryRead, ExportRequest
from app.services.excel_exporter import generate_siged_workbook
from app.services.metrics_engine import sort_activities_mandatory

router = APIRouter(prefix="/api/exports", tags=["Exportaciones"])


@router.get("/history", response_model=List[ExportHistoryRead])
def list_export_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[ExportHistoryRead]:
    stmt = select(ExportHistory).order_by(ExportHistory.created_at.desc(), ExportHistory.id.desc())
    if not has_permission(current_user, "viewGlobalDashboard"):
        stmt = stmt.where(ExportHistory.exported_by_id == current_user.id)
    items = db.scalars(stmt.limit(100)).all()
    return [ExportHistoryRead.model_validate(item) for item in items]


@router.post("/excel")
def export_excel_report(
    payload: ExportRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("exportExcel")),
) -> StreamingResponse:
    filters = payload.filters or {}
    stmt = select(Activity).options(joinedload(Activity.owner))

    is_global = has_permission(current_user, "viewGlobalDashboard")
    if not is_global:
        stmt = stmt.where(Activity.user_id == current_user.id)
    elif filters.get("userIds"):
        stmt = stmt.where(Activity.user_id.in_(filters["userIds"]))

    if filters.get("priorities"):
        stmt = stmt.where(Activity.priority.in_(filters["priorities"]))
    if filters.get("weeks"):
        stmt = stmt.where(Activity.iso_week.in_(filters["weeks"]))
    if filters.get("origins"):
        stmt = stmt.where(Activity.origin.in_(filters["origins"]))

    activities = list(db.scalars(stmt).unique().all())

    if filters.get("months"):
        month_set = set(filters["months"])
        activities = [a for a in activities if a.record_date and a.record_date.month in month_set]

    if is_global:
        if filters.get("roles"):
            role_set = set(filters["roles"])
            activities = [a for a in activities if a.owner and a.owner.role_name in role_set]
        if filters.get("teams"):
            team_set = set(filters["teams"])
            activities = [a for a in activities if a.owner and a.owner.team_name in team_set]

    sorted_acts = sort_activities_mandatory(activities)
    users_by_id: Dict[int, User] = {}
    for act in sorted_acts:
        if act.owner:
            users_by_id[act.user_id] = act.owner

    evals_by_act: Dict[int, List[EvaluationHistory]] = defaultdict(list)
    if sorted_acts:
        act_ids = [a.id for a in sorted_acts]
        evals = db.scalars(
            select(EvaluationHistory)
            .where(EvaluationHistory.activity_id.in_(act_ids))
            .order_by(EvaluationHistory.created_at.desc())
        ).all()
        for ev in evals:
            evals_by_act[ev.activity_id].append(ev)

    buffer, sheets_included = generate_siged_workbook(
        activities=sorted_acts,
        users_by_id=users_by_id,
        evaluations_by_activity=evals_by_act,
        cutoff_note=payload.cutoff_note.strip(),
        exported_by_name=current_user.full_name,
        include_evaluations_sheet=payload.include_evaluations_sheet,
        include_ranking_sheet=payload.include_ranking_sheet,
    )

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"SIGED_Reporte_{stamp}.xlsx"

    # Solo persistimos metadatos del histórico en PostgreSQL (nunca el binario)
    record = ExportHistory(
        exported_by_id=current_user.id,
        exported_by_name=current_user.full_name,
        cutoff_note=payload.cutoff_note.strip(),
        filename=filename,
        sheets_included=sheets_included,
        record_count=len(sorted_acts),
        filters_snapshot=filters,
    )
    db.add(record)
    db.commit()

    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "X-Export-Filename": filename,
        "Access-Control-Expose-Headers": "Content-Disposition, X-Export-Filename",
    }
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )
