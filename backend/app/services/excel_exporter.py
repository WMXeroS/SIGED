from collections import defaultdict
from datetime import datetime
from io import BytesIO
from typing import Dict, List, Tuple

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from app.models.activity import Activity, EvaluationHistory
from app.models.user import User

NAVY_HEADER_FILL = PatternFill(start_color="002060", end_color="002060", fill_type="solid")
CALC_GRAY_FILL = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
ZEBRA_FILL = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
GREEN_FILL = PatternFill(start_color="EAF7DC", end_color="EAF7DC", fill_type="solid")
YELLOW_FILL = PatternFill(start_color="FEF9C3", end_color="FEF9C3", fill_type="solid")
RED_FILL = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")

HEADER_FONT = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=13, bold=True, color="002060")
SUBTITLE_FONT = Font(name="Calibri", size=9, italic=True, color="475569")
BODY_FONT = Font(name="Calibri", size=10, color="0F172A")
BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
GREEN_FONT = Font(name="Calibri", size=10, bold=True, color="4D8B1F")
YELLOW_FONT = Font(name="Calibri", size=10, bold=True, color="A16207")
RED_FONT = Font(name="Calibri", size=10, bold=True, color="DC2626")

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def _auto_fit_columns(ws, max_width: int = 44) -> None:
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        for cell in col:
            if cell.row in (1, 2):
                continue
            val = "" if cell.value is None else str(cell.value)
            max_len = max(max_len, len(val))
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), max_width)


def _safe_float(val, default: float = 0.0) -> float:
    return float(val) if val is not None else default


def generate_siged_workbook(
    activities: List[Activity],
    users_by_id: Dict[int, User],
    evaluations_by_activity: Dict[int, List[EvaluationHistory]],
    cutoff_note: str,
    exported_by_name: str,
    include_evaluations_sheet: bool = True,
    include_ranking_sheet: bool = True,
) -> Tuple[BytesIO, List[str]]:
    """
    Genera en memoria un archivo .xlsx multi-hoja institucional de SIGED.
    No almacena binarios en base de datos.
    """
    wb = Workbook()
    sheets_included: List[str] = ["Bitácora de Actividades"]
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    # =========================================================================
    # HOJA 1: BITÁCORA DE ACTIVIDADES (OBLIGATORIA)
    # =========================================================================
    ws1 = wb.active
    ws1.title = "Bitácora de Actividades"
    ws1.views.sheetView[0].showGridLines = True

    ws1["A1"] = "SIGED — BITÁCORA EJECUTIVA DE ACTIVIDADES Y DESEMPEÑO"
    ws1["A1"].font = TITLE_FONT
    ws1["A2"] = f"Corte generado por: {exported_by_name} | Fecha: {now_str} | Nota de corte: {cutoff_note or 'Sin nota'}"
    ws1["A2"].font = SUBTITLE_FONT

    headers_s1 = [
        ("ID", False),
        ("Fecha Registro", False),
        ("Semana (Auto)", True),
        ("Gestor", False),
        ("Usuario", False),
        ("Rol Técnico", False),
        ("Equipo", False),
        ("Origen", False),
        ("Macro-Actividad", False),
        ("Actividad / Descripción", False),
        ("Prioridad", False),
        ("Horas Asig.", False),
        ("Hrs Sem. (Auto)", True),
        ("Fecha Inicio", False),
        ("Fecha Entrega", False),
        ("Días Atraso (Auto)", True),
        ("Días Anticip. (Auto)", True),
        ("Estado (Auto)", True),
        ("Penalización (Auto)", True),
        ("Bonificación (Auto)", True),
        ("Saldo Pts (Auto)", True),
        ("Productividad (Auto)", True),
        ("Calidad", False),
        ("Oportuno", False),
        ("ID Base (Auto)", True),
        ("ID Final (Auto)", True),
        ("Última Justificación", False),
    ]

    header_row_idx = 4
    calculated_col_indices = set()

    for col_idx, (title, is_calc) in enumerate(headers_s1, start=1):
        if is_calc:
            calculated_col_indices.add(col_idx)
        cell = ws1.cell(row=header_row_idx, column=col_idx, value=title)
        cell.fill = NAVY_HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws1.row_dimensions[header_row_idx].height = 28

    for idx, act in enumerate(activities, start=header_row_idx + 1):
        owner = users_by_id.get(act.user_id)
        penalty = _safe_float(act.penalty_points)
        bonus = _safe_float(act.bonus_points)
        row_values = [
            act.id,
            act.record_date.isoformat() if act.record_date else "",
            act.week_label or "",
            owner.full_name if owner else f"Usuario #{act.user_id}",
            owner.username if owner else "",
            owner.role_name if owner else "",
            owner.team_name if owner else "",
            act.origin or "",
            act.macro_activity or "",
            act.description or "",
            act.priority or "",
            round(_safe_float(act.assigned_hours), 2),
            round(_safe_float(act.weekly_total_hours), 2),
            act.due_date.isoformat() if act.due_date else "",
            act.actual_delivery.isoformat() if act.actual_delivery else "",
            act.delay_days or 0,
            act.early_days or 0,
            act.status or "",
            -round(penalty, 2) if penalty > 0 else 0.0,
            round(bonus, 2),
            round(_safe_float(act.net_points), 2),
            round(_safe_float(act.productivity_score), 2),
            round(float(act.quality_score), 2) if act.quality_score is not None else "Pendiente",
            round(float(act.timeliness_score), 2) if act.timeliness_score is not None else "Pendiente",
            round(float(act.id_base), 2) if act.id_base is not None else "Pendiente",
            round(float(act.id_final), 2) if act.id_final is not None else "Pendiente",
            act.latest_justification or "",
        ]
        for col_idx, val in enumerate(row_values, start=1):
            cell = ws1.cell(row=idx, column=col_idx, value=val)
            cell.font = BODY_FONT
            cell.border = THIN_BORDER

            # Columnas calculadas siempre en gris institucional #F1F5F9
            if col_idx in calculated_col_indices:
                cell.fill = CALC_GRAY_FILL
            elif idx % 2 == 1:
                cell.fill = ZEBRA_FILL

            # Colores semánticos en prioridad y estado
            if col_idx == 11 and val == "Alta":
                cell.font = RED_FONT
                cell.fill = RED_FILL
            elif col_idx == 18:
                if val == "Terminado":
                    cell.font = GREEN_FONT
                    cell.fill = GREEN_FILL
                elif val == "En Proceso":
                    cell.font = YELLOW_FONT
                    cell.fill = YELLOW_FILL
                elif val == "Retrasado":
                    cell.font = RED_FONT
                    cell.fill = RED_FILL
            elif col_idx == 26 and isinstance(val, (int, float)):
                cell.font = GREEN_FONT if val >= 90 else (YELLOW_FONT if val >= 75 else RED_FONT)

            if col_idx in (1, 3, 11, 14, 15, 16, 17, 18):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif isinstance(val, (int, float)):
                cell.alignment = Alignment(horizontal="right", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=(col_idx in (10, 27)))

    ws1.freeze_panes = "A5"
    ws1.auto_filter.ref = f"A4:{get_column_letter(len(headers_s1))}{max(header_row_idx, header_row_idx + len(activities))}"
    _auto_fit_columns(ws1)

    # =========================================================================
    # HOJA 2: RESUMEN POR EQUIPO Y MACRO-ACTIVIDAD (OPCIONAL)
    # =========================================================================
    if include_evaluations_sheet:
        sheets_included.append("Resumen Macro-Actividades")
        ws2 = wb.create_sheet(title="Resumen Macro-Actividades")
        ws2["A1"] = "SIGED — RESUMEN POR EQUIPO Y MACRO-ACTIVIDAD"
        ws2["A1"].font = TITLE_FONT
        ws2["A2"] = f"Generado: {now_str} | Nota de corte: {cutoff_note or 'Sin nota'}"
        ws2["A2"].font = SUBTITLE_FONT

        headers_s2 = [
            "Equipo",
            "Origen",
            "Macro-Actividad",
            "Total Actividades",
            "Terminadas",
            "En Proceso",
            "Retrasadas",
            "Horas Totales",
            "Prom. Productividad",
            "Prom. Calidad",
            "Prom. Oportuno",
            "Bonificaciones (+)",
            "Penalizaciones (-)",
            "ID Promedio Final",
            "Nivel Desempeño",
        ]
        for col_idx, title in enumerate(headers_s2, start=1):
            c = ws2.cell(row=4, column=col_idx, value=title)
            c.fill = NAVY_HEADER_FILL
            c.font = HEADER_FONT
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = THIN_BORDER
        ws2.row_dimensions[4].height = 28

        grouped_macro: Dict[Tuple[str, str, str], List[Activity]] = defaultdict(list)
        for act in activities:
            owner = users_by_id.get(act.user_id)
            team = owner.team_name if owner else "Sin equipo"
            key = (team, act.origin or "Sin origen", act.macro_activity or "NA")
            grouped_macro[key].append(act)

        row_ptr = 5
        for (team, origin, macro), acts in sorted(grouped_macro.items()):
            graded = [a for a in acts if a.id_final is not None]
            done_cnt = sum(1 for a in acts if a.status == "Terminado")
            prog_cnt = sum(1 for a in acts if a.status == "En Proceso")
            late_cnt = sum(1 for a in acts if a.status == "Retrasado")
            total_hours = sum(_safe_float(a.assigned_hours) for a in acts)
            avg_prod = sum(_safe_float(a.productivity_score) for a in acts) / len(acts)
            avg_qual = sum(_safe_float(a.quality_score) for a in graded) / len(graded) if graded else 0.0
            avg_time = sum(_safe_float(a.timeliness_score) for a in graded) / len(graded) if graded else 0.0
            avg_id = sum(_safe_float(a.id_final) for a in graded) / len(graded) if graded else 0.0
            total_bonus = sum(_safe_float(a.bonus_points) for a in acts)
            total_penalty = sum(_safe_float(a.penalty_points) for a in acts)
            level = (
                "Sin Calificar"
                if not graded
                else ("Óptimo" if avg_id >= 90 else ("Aceptable" if avg_id >= 75 else "Crítico"))
            )

            vals = [
                team,
                origin,
                macro,
                len(acts),
                done_cnt,
                prog_cnt,
                late_cnt,
                round(total_hours, 2),
                round(avg_prod, 2),
                round(avg_qual, 2),
                round(avg_time, 2),
                round(total_bonus, 2),
                -round(total_penalty, 2) if total_penalty > 0 else 0.0,
                round(avg_id, 2),
                level,
            ]
            for col_idx, val in enumerate(vals, start=1):
                c = ws2.cell(row=row_ptr, column=col_idx, value=val)
                c.font = BOLD_FONT if col_idx in (3, 14) else BODY_FONT
                c.border = THIN_BORDER
                if col_idx in (8, 9, 12, 13, 14):
                    c.fill = CALC_GRAY_FILL
                elif row_ptr % 2 == 1:
                    c.fill = ZEBRA_FILL

                if col_idx == 15:
                    if level == "Óptimo":
                        c.font = GREEN_FONT
                        c.fill = GREEN_FILL
                    elif level == "Aceptable":
                        c.font = YELLOW_FONT
                        c.fill = YELLOW_FILL
                    elif level == "Crítico":
                        c.font = RED_FONT
                        c.fill = RED_FILL

                c.alignment = Alignment(
                    horizontal="center" if col_idx in (1, 2, 15) else ("right" if isinstance(val, (int, float)) else "left"),
                    vertical="center",
                    wrap_text=(col_idx == 3),
                )
            row_ptr += 1

        ws2.freeze_panes = "A5"
        ws2.auto_filter.ref = f"A4:{get_column_letter(len(headers_s2))}{max(4, row_ptr - 1)}"
        _auto_fit_columns(ws2)

    # =========================================================================
    # HOJA 3: MEJORES GESTORES (RANKING COMPLETO) (OPCIONAL)
    # =========================================================================
    if include_ranking_sheet:
        sheets_included.append("Mejores Gestores")
        ws3 = wb.create_sheet(title="Mejores Gestores")
        ws3["A1"] = "SIGED — RANKING EJECUTIVO DE GESTORES"
        ws3["A1"].font = TITLE_FONT
        ws3["A2"] = f"Generado: {now_str} | Nota de corte: {cutoff_note or 'Sin nota'}"
        ws3["A2"].font = SUBTITLE_FONT

        headers_s3 = [
            "Posición",
            "Gestor",
            "Usuario",
            "Rol Técnico",
            "Equipo",
            "Actividades",
            "Horas Totales",
            "Meta Semanal (h)",
            "Prom. Productividad",
            "Prom. Calidad",
            "Prom. Oportuno",
            "Bonificaciones (+)",
            "Penalizaciones (-)",
            "Saldo Puntos",
            "ID Promedio Final",
            "Nivel Desempeño",
        ]
        for col_idx, title in enumerate(headers_s3, start=1):
            c = ws3.cell(row=4, column=col_idx, value=title)
            c.fill = NAVY_HEADER_FILL
            c.font = HEADER_FONT
            c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            c.border = THIN_BORDER
        ws3.row_dimensions[4].height = 26

        grouped: Dict[int, List[Activity]] = defaultdict(list)
        for act in activities:
            grouped[act.user_id].append(act)

        ranking_rows = []
        for uid, acts in grouped.items():
            owner = users_by_id.get(uid)
            graded = [a for a in acts if a.id_final is not None]
            avg_prod = sum(_safe_float(a.productivity_score) for a in acts) / len(acts)
            avg_qual = sum(_safe_float(a.quality_score) for a in graded) / len(graded) if graded else 0.0
            avg_time = sum(_safe_float(a.timeliness_score) for a in graded) / len(graded) if graded else 0.0
            avg_id = sum(_safe_float(a.id_final) for a in graded) / len(graded) if graded else 0.0
            total_hours = sum(_safe_float(a.assigned_hours) for a in acts)
            total_bonus = sum(_safe_float(a.bonus_points) for a in acts)
            total_penalty = sum(_safe_float(a.penalty_points) for a in acts)
            ranking_rows.append(
                {
                    "name": owner.full_name if owner else f"Usuario #{uid}",
                    "username": owner.username if owner else "",
                    "role": owner.role_name if owner else "",
                    "team": owner.team_name if owner else "",
                    "goal": owner.weekly_goal_hours if owner else 24.0,
                    "count": len(acts),
                    "hours": round(total_hours, 2),
                    "prod": round(avg_prod, 2),
                    "qual": round(avg_qual, 2),
                    "time": round(avg_time, 2),
                    "bonus": round(total_bonus, 2),
                    "penalty": round(total_penalty, 2),
                    "net": round(total_bonus - total_penalty, 2),
                    "id_final": round(avg_id, 2),
                    "graded_count": len(graded),
                }
            )

        ranking_rows.sort(key=lambda r: (-r["id_final"], -r["prod"], -r["hours"]))

        for pos, row in enumerate(ranking_rows, start=1):
            r_idx = 4 + pos
            level = (
                "Sin Calificar"
                if row["graded_count"] == 0
                else ("Óptimo" if row["id_final"] >= 90 else ("Aceptable" if row["id_final"] >= 75 else "Crítico"))
            )
            vals = [
                pos,
                row["name"],
                row["username"],
                row["role"],
                row["team"],
                row["count"],
                row["hours"],
                row["goal"],
                row["prod"],
                row["qual"],
                row["time"],
                row["bonus"],
                -row["penalty"] if row["penalty"] > 0 else 0.0,
                row["net"],
                row["id_final"],
                level,
            ]
            for col_idx, val in enumerate(vals, start=1):
                c = ws3.cell(row=r_idx, column=col_idx, value=val)
                c.font = BOLD_FONT if col_idx in (1, 2, 15) else BODY_FONT
                c.border = THIN_BORDER
                if col_idx in (9, 12, 13, 14, 15):
                    c.fill = CALC_GRAY_FILL
                if col_idx == 16:
                    if level == "Óptimo":
                        c.font = GREEN_FONT
                        c.fill = GREEN_FILL
                    elif level == "Aceptable":
                        c.font = YELLOW_FONT
                        c.fill = YELLOW_FILL
                    elif level == "Crítico":
                        c.font = RED_FONT
                        c.fill = RED_FILL
                c.alignment = Alignment(
                    horizontal="center" if col_idx in (1, 16) else ("right" if isinstance(val, (int, float)) else "left"),
                    vertical="center",
                )

        ws3.freeze_panes = "A5"
        ws3.auto_filter.ref = f"A4:{get_column_letter(len(headers_s3))}{max(4, 4 + len(ranking_rows))}"
        _auto_fit_columns(ws3)

    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer, sheets_included
