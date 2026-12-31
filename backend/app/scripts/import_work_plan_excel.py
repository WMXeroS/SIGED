"""
Importador CLI idempotente del módulo «Plan de Trabajo 2026» desde Excel hacia PostgreSQL.

Guarda únicamente los valores literales del Excel (`data_only=True`), preservando `NULL`
para celdas vacías y sin inferir dominios, estados de validación ni banderas de alerta.

Uso desde `backend/`:
    python -m app.scripts.import_work_plan_excel --file "3 Evaluación_RMMM_IESS_Consolidado 23 ene 26 (Reparado).xlsx" --year 2026 --dry-run
    python -m app.scripts.import_work_plan_excel --file "3 Evaluación_RMMM_IESS_Consolidado 23 ene 26 (Reparado).xlsx" --year 2026 --replace
"""
from __future__ import annotations

import argparse
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from difflib import SequenceMatcher
from pathlib import Path
import re
import sys
import unicodedata
import warnings
from typing import Any, Dict, List, Optional, Sequence, Tuple

import openpyxl
from openpyxl.cell.cell import Cell
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

_BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.core.database import SessionLocal  # noqa: E402
from app.models.user import User  # noqa: E402
from app.models.work_plan import (  # noqa: E402
    WorkPlanActivity,
    WorkPlanAssignment,
    WorkPlanCategory,
    WorkPlanProject,
)

SHEET_SPECS: List[Tuple[str, str]] = [
    ("Plan de Trabajo 2026", "plan_trabajo"),
    ("Levantamiento Plan Trabajo 2026", "levantamiento"),
    ("Plan de Acción 2026", "plan_accion"),
]

SPANISH_MONTHS: Dict[str, int] = {
    "ene": 1, "enero": 1, "jan": 1, "january": 1,
    "feb": 2, "febrero": 2, "february": 2,
    "mar": 3, "marzo": 3, "march": 3,
    "abr": 4, "abril": 4, "apr": 4, "april": 4,
    "may": 5, "mayo": 5,
    "jun": 6, "junio": 6, "june": 6,
    "jul": 7, "julio": 7, "july": 7,
    "ago": 8, "agosto": 8, "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "set": 9, "septiembre": 9, "setiembre": 9, "september": 9,
    "oct": 10, "octubre": 10, "october": 10,
    "nov": 11, "noviembre": 11, "november": 11,
    "dic": 12, "diciembre": 12, "dec": 12, "december": 12,
}

EXCEL_ERROR_TOKENS = {"#DIV/0!", "#REF!", "#VALUE!", "#N/A", "#NAME?", "#NUM!", "#NULL!"}
FOOTER_TOKENS = {"TOTAL", "SUBTOTAL", "AVANCE", "RESUMEN", "TOTAL GENERAL"}
GANTT_MONTH_HEADERS = {
    "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
    "JULIO", "AGOSTO", "SEPTIEMBRE", "SETIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE",
}


# ------------------------------------------------------- normalización texto
def strip_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def norm_key(value: Any) -> str:
    if value is None:
        return ""
    text = strip_accents(str(value))
    text = re.sub(r"[\r\n\t]+", " ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def norm_header(value: Any) -> str:
    if value is None:
        return ""
    text = strip_accents(str(value)).upper()
    text = re.sub(r"[\r\n\t]+", " ", text)
    text = text.replace("RESSPONSABLE", "RESPONSABLE")
    text = text.replace("PROTECTO", "PROYECTO")
    text = text.replace("ADMINSTRACION", "ADMINISTRACION")
    text = re.sub(r"[^A-Z0-9+/\.\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_str(value: Any, max_len: Optional[int] = None) -> Optional[str]:
    if value is None:
        return None
    s = str(value).strip()
    if not s or s.upper() in EXCEL_ERROR_TOKENS:
        return None
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in s.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    if not cleaned:
        return None
    return cleaned[:max_len] if max_len is not None else cleaned


def split_multiline(value: Any) -> List[str]:
    if value is None:
        return []
    raw = str(value).replace("\r\n", "\n").replace("\r", "\n")
    items: List[str] = []
    for line in raw.split("\n"):
        cleaned = re.sub(r"\s+", " ", line).strip(" -•;\t")
        if cleaned and cleaned.upper() not in EXCEL_ERROR_TOKENS and cleaned.upper() not in {"N/A", "NA", "-"}:
            items.append(cleaned)
    return items


# --------------------------------------------------- parseo numérico y fechas
def parse_int(value: Any) -> Optional[int]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        if value != value:  # NaN
            return None
        return int(round(value))
    s = str(value).strip()
    if not s or s.upper() in EXCEL_ERROR_TOKENS:
        return None
    try:
        return int(round(float(s.replace(",", "."))))
    except ValueError:
        return None


def parse_number_opt(value: Any) -> Optional[float]:
    """
    Convierte números o porcentajes de Excel (decimal o texto como `"0,8182%"`)
    preservando `None` cuando la celda está vacía o contiene error Excel.
    """
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if value != value:  # NaN
            return None
        return float(value)
    s = str(value).strip()
    if not s or s.upper() in EXCEL_ERROR_TOKENS:
        return None
    has_pct = "%" in s
    s = s.replace("%", "").replace(" ", "")
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        num = float(s)
    except ValueError:
        return None
    return (num / 100.0) if has_pct else num


def parse_date(value: Any) -> Optional[date]:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, (int, float)):
        if 20000 <= value <= 80000:
            return date(1899, 12, 30) + timedelta(days=int(value))
        return None

    raw = strip_accents(str(value)).strip().lower()
    if not raw or raw.upper() in EXCEL_ERROR_TOKENS:
        return None

    raw_clean = re.sub(r"\s+de\s+", "-", raw)
    raw_clean = re.sub(r"[\s\.]+", "-", raw_clean)
    raw_clean = raw_clean.replace("/", "-")
    raw_clean = re.sub(r"-+", "-", raw_clean).strip("-")

    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|t|\s)", raw_clean)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            return None

    m = re.match(r"^(\d{1,2})-(\d{1,2})-(\d{2,4})$", raw_clean)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y < 100:
            y = 2000 + y if y < 70 else 1900 + y
        try:
            return date(y, mo, d)
        except ValueError:
            return None

    m = re.match(r"^(\d{1,2})-([a-z]+)-(\d{2,4})$", raw_clean)
    if m:
        d = int(m.group(1))
        mo = SPANISH_MONTHS.get(m.group(2))
        y = int(m.group(3))
        if y < 100:
            y = 2000 + y if y < 70 else 1900 + y
        if mo:
            try:
                return date(y, mo, d)
            except ValueError:
                return None

    m = re.match(r"^([a-z]+)-(\d{1,2})-(\d{2,4})$", raw_clean)
    if m:
        mo = SPANISH_MONTHS.get(m.group(1))
        d = int(m.group(2))
        y = int(m.group(3))
        if y < 100:
            y = 2000 + y if y < 70 else 1900 + y
        if mo:
            try:
                return date(y, mo, d)
            except ValueError:
                return None

    return None


def get_fill_rgb(cell: Optional[Cell]) -> Optional[str]:
    if cell is None or cell.fill is None or not cell.fill.fill_type or cell.fill.fill_type == "none":
        return None
    fg = cell.fill.fgColor
    if fg is None or fg.type != "rgb" or not fg.rgb:
        return None
    rgb = str(fg.rgb).upper()
    if len(rgb) == 8:
        rgb = rgb[2:]
    if len(rgb) != 6 or rgb in {"000000", "FFFFFF"}:
        return None
    return rgb


# ------------------------------------------------------ mapeo de usuarios BD
class UserMatcher:
    def __init__(self, users: Sequence[User]):
        self.exact: Dict[str, int] = {}
        self.abbrev: Dict[Tuple[str, str], Optional[int]] = {}
        self.by_last_initial: Dict[str, List[Tuple[str, int]]] = {}

        for u in users:
            key = self._clean_name(u.full_name)
            if not key:
                continue
            self.exact[key] = u.id
            tokens = key.split()
            if len(tokens) >= 2:
                first = tokens[0]
                last_initial = tokens[1][0]
                pair = (first, last_initial)
                if pair in self.abbrev:
                    self.abbrev[pair] = None
                else:
                    self.abbrev[pair] = u.id
                self.by_last_initial.setdefault(last_initial, []).append((first, u.id))

    @staticmethod
    def _clean_name(name: str) -> str:
        s = strip_accents(name).lower()
        s = re.sub(r"[^a-z\s]", " ", s)
        return re.sub(r"\s+", " ", s).strip()

    def match(self, person_name: str) -> Optional[int]:
        key = self._clean_name(person_name)
        if not key:
            return None
        if key in self.exact:
            return self.exact[key]
        tokens = key.split()
        if len(tokens) >= 2:
            first = tokens[0]
            for candidate_surname in (tokens[1], tokens[-1]):
                uid = self.abbrev.get((first, candidate_surname[0]))
                if uid is not None:
                    return uid
            initial = tokens[1][0]
            candidates = self.by_last_initial.get(initial, [])
            best_uid: Optional[int] = None
            best_score = 0.0
            tied = False
            for cand_first, cand_uid in candidates:
                score = SequenceMatcher(None, first, cand_first).ratio()
                if score > best_score:
                    best_score = score
                    best_uid = cand_uid
                    tied = False
                elif abs(score - best_score) < 1e-6:
                    tied = True
            if best_uid is not None and best_score >= 0.85 and not tied:
                return best_uid
        return None


# Columnas ocultas permitidas explícitamente por etapa (W, X, Y, Z)
ALLOWED_HIDDEN_COLS_BY_PLAN: Dict[str, set[str]] = {
    "plan_trabajo": {"W", "X", "Y", "Z"},
    "levantamiento": {"W", "X", "Y", "Z"},
    "plan_accion": set(),
}

# Columnas ignoradas explícitamente por etapa (totales redundantes y cierre 2025)
IGNORED_COLS_BY_PLAN: Dict[str, set[str]] = {
    "plan_trabajo": {"V", "AA", "AB", "AC", "AD", "AE", "AF", "AG"},
    "levantamiento": {"T", "V", "AA", "AB", "AC", "AD", "AE", "AF", "AG"},
    "plan_accion": set(),
}


# -------------------------------------------- detección dinámica de columnas
def get_hidden_columns(ws: Worksheet) -> set[str]:
    """
    Expande los rangos `dim.min..dim.max` de `ws.column_dimensions` para obtener
    el conjunto exacto de letras de columnas ocultas en la hoja.
    """
    hidden_cols: set[str] = set()
    for col_key, dim in ws.column_dimensions.items():
        if dim.hidden:
            if dim.min and dim.max:
                for idx in range(dim.min, dim.max + 1):
                    hidden_cols.add(get_column_letter(idx))
            elif isinstance(col_key, str) and col_key.isalpha():
                hidden_cols.add(col_key.upper())
    return hidden_cols


def get_skipped_columns(ws: Worksheet, plan_type: str) -> set[str]:
    """
    Combina columnas ocultas con la lista blanca/negra explícita por etapa:
    - Permite W, X, Y, Z aunque estén ocultas en `plan_trabajo` y `levantamiento`.
    - Ignora explícitamente V, AA..AG (y T en `levantamiento`), más cualquier otra oculta.
    """
    hidden = get_hidden_columns(ws)
    allowed_hidden = ALLOWED_HIDDEN_COLS_BY_PLAN.get(plan_type, set())
    explicit_ignored = IGNORED_COLS_BY_PLAN.get(plan_type, set())
    return (hidden - allowed_hidden) | explicit_ignored


@dataclass
class HeaderMap:
    header_row: int
    cols: Dict[str, int]
    max_data_col: int
    hidden_cols: set[str] = field(default_factory=set)
    weighted_executed_col: Optional[int] = None
    extra_responsible_col: Optional[int] = None
    cutoff_date_col: Optional[int] = None
    sheet_factor: Optional[float] = None


def match_header_field(norm_text: str) -> Optional[str]:
    if not norm_text:
        return None
    if norm_text in {"NO", "NO.", "NRO", "NRO.", "N", "NUM", "NUMERO"}:
        return "item_number"
    if "PROYECTO" in norm_text and "INICIATIVA" in norm_text:
        if "PESO" in norm_text:
            if "TOTAL" in norm_text or "2025+2026" in norm_text or ("2025" in norm_text and "2026" in norm_text):
                return "weight_total"
            if "2025" in norm_text and "PLANIFICADO" not in norm_text and "EJECUTADO" not in norm_text:
                return "weight_2025"
            if "2026" in norm_text:
                return "weight_2026"
            return None
        if "PONDERACION" not in norm_text:
            return "project_name"
    if norm_text in {"ACTIVIDADES", "ACTIVIDAD"}:
        return "description"
    if "PRODUCTO ESPERADO" in norm_text or "MEDIO DE VERIFICACION" in norm_text:
        return "expected_product"
    if "DIAS LABORABLES" in norm_text:
        return "working_days"
    if "FECHA INICIO" in norm_text:
        return "start_date"
    if "FECHA FIN" in norm_text:
        return "end_date"
    if "NRO" in norm_text and "DIAS" in norm_text:
        return "nro_dias"
    if "NRO" in norm_text and "MESES" in norm_text:
        return "nro_meses"
    if "SUBDIRECCION" in norm_text and "DNRI" in norm_text:
        return "dnri_subdirection"
    if "AREA RESPONSABLE" in norm_text:
        return "responsible_area"
    if "AREA CON LA CUAL SE INTERACTUA" in norm_text or "INTERACTUA" in norm_text:
        return "interacting_area"
    if "RECURSO NECESARIO" in norm_text or norm_text == "RECURSO":
        return "required_resource"
    if "DIAS PARA LA FECHA LIMITE" in norm_text or "FECHA LIMITE" in norm_text:
        return "dias_fecha_limite"
    if "PONDERACION TOTAL" in norm_text:
        return "project_weight_pct"
    if "TOTAL" in norm_text and "PORCENTAJE A EJECUTAR" in norm_text and "2025" in norm_text:
        return "total_target_pct_2025"
    if "PORCENTAJE A EJECUTAR" in norm_text and "2025" in norm_text and "TOTAL" not in norm_text:
        return "target_pct_2025"
    if "PORCENTAJE A EJECUTAR" in norm_text and "2026" in norm_text and "TOTAL" not in norm_text:
        return "target_pct_2026"
    if "NOMBRE" in norm_text and "RESPONSABLE" in norm_text:
        return "names_responsable"
    if "NOMBRE" in norm_text and "COORDINADOR" in norm_text:
        return "names_coordinador"
    if "RESPONSABLE DE LA EJECUCION" in norm_text and "NOMBRE" not in norm_text:
        return "role_responsable"
    if norm_text == "COORDINADOR":
        return "role_coordinador"
    if "PORCENTAJE EJECUTADO" in norm_text and "2026" in norm_text and "TOTAL" not in norm_text:
        return "executed_pct_2026"
    if norm_text == "VALIDACION":
        return "validation_status"
    if norm_text == "MES":
        return "mes"
    if "AVANCE PROYECTADO" in norm_text:
        return "avance_proyectado"
    if "AVANCE EFECTIVO" in norm_text:
        return "avance_efectivo"
    return None


def detect_headers(ws: Worksheet, plan_type: str) -> HeaderMap:
    skipped_cols = get_skipped_columns(ws, plan_type)
    max_scan_col = min(ws.max_column, 60)
    best_row: Optional[int] = None
    best_cols: Dict[str, int] = {}

    for r in range(1, min(ws.max_row, 20) + 1):
        found: Dict[str, int] = {}
        for c in range(1, max_scan_col + 1):
            if get_column_letter(c) in skipped_cols:
                continue
            raw = ws.cell(r, c).value
            if raw is None:
                continue
            if isinstance(raw, (int, float)) and found:
                break
            nh = norm_header(raw)
            if nh in GANTT_MONTH_HEADERS and found:
                break
            field_name = match_header_field(nh)
            if field_name and field_name not in found:
                found[field_name] = c
                if field_name == "avance_efectivo":
                    break
        if "project_name" in found and "description" in found:
            best_row = r
            best_cols = found
            break

    if best_row is None:
        raise ValueError(f"No se pudo detectar la fila de encabezados en la hoja '{ws.title}'.")

    max_data_col = max(best_cols.values())
    weighted_col: Optional[int] = None
    extra_resp_col: Optional[int] = None
    cutoff_col: Optional[int] = None

    if "executed_pct_2026" in best_cols:
        exec_col = best_cols["executed_pct_2026"]
        # Columna sin encabezado inmediatamente después de PORCENTAJE EJECUTADO 2026
        if (
            exec_col + 1 <= ws.max_column
            and get_column_letter(exec_col + 1) not in skipped_cols
            and ws.cell(best_row, exec_col + 1).value is None
        ):
            weighted_col = exec_col + 1
            max_data_col = max(max_data_col, weighted_col)
        # En «Levantamiento Plan Trabajo 2026», las columnas sin encabezado AJ (responsable_corte)
        # y AK (cutoff_date) se omiten por el momento; se conserva únicamente Y (responsable) y Z (coordinador).
        # Para reactivarlas en el futuro:
        # if plan_type == "levantamiento":
        #     if exec_col + 2 <= ws.max_column and get_column_letter(exec_col + 2) not in skipped_cols:
        #         extra_resp_col = exec_col + 2
        #         max_data_col = max(max_data_col, extra_resp_col)
        #     if exec_col + 3 <= ws.max_column and get_column_letter(exec_col + 3) not in skipped_cols:
        #         cutoff_col = exec_col + 3
        #         max_data_col = max(max_data_col, cutoff_col)

    # Factor numérico superior de la hoja (fila inmediatamente anterior al encabezado, ej. AH5)
    sheet_factor: Optional[float] = None
    if best_row > 1:
        upper_row = best_row - 1
        for c in range(1, max_data_col + 1):
            if get_column_letter(c) in skipped_cols:
                continue
            val = ws.cell(upper_row, c).value
            if isinstance(val, (int, float)) and not isinstance(val, bool) and val == val:
                sheet_factor = float(val)
                break

    return HeaderMap(
        header_row=best_row,
        cols=best_cols,
        max_data_col=max_data_col,
        hidden_cols=skipped_cols,
        weighted_executed_col=weighted_col,
        extra_responsible_col=extra_resp_col,
        cutoff_date_col=cutoff_col,
        sheet_factor=sheet_factor,
    )


# ----------------------------------------------- resolución de celdas combinadas
class MergedLookup:
    def __init__(self, ws: Worksheet, max_col: int):
        self.origin: Dict[Tuple[int, int], Tuple[int, int]] = {}
        self.horizontal_banners: Dict[int, List[Tuple[int, int]]] = {}
        for rng in ws.merged_cells.ranges:
            if rng.min_col > max_col:
                continue
            clipped_max_col = min(rng.max_col, max_col)
            if rng.min_row == rng.max_row and (clipped_max_col - rng.min_col) >= 3:
                self.horizontal_banners.setdefault(rng.min_row, []).append(
                    (rng.min_col, clipped_max_col)
                )
            for r in range(rng.min_row, rng.max_row + 1):
                for c in range(rng.min_col, clipped_max_col + 1):
                    self.origin[(r, c)] = (rng.min_row, rng.min_col)

    def cell(self, ws: Worksheet, row: int, col: int) -> Cell:
        top_r, top_c = self.origin.get((row, col), (row, col))
        return ws.cell(top_r, top_c)

    def value(self, ws: Worksheet, row: int, col: int) -> Any:
        return self.cell(ws, row, col).value

    def is_horizontal_banner(self, row: int, col: int) -> bool:
        for c1, c2 in self.horizontal_banners.get(row, []):
            if c1 <= col <= c2:
                return True
        return False


# ------------------------------------------------ estructuras intermedias
@dataclass
class ParsedAssignment:
    person_name: str
    role_title: Optional[str]
    assignment_type: str
    user_id: Optional[int] = None


@dataclass
class ParsedActivity:
    sort_order: int
    description: str
    expected_product: Optional[str]
    working_days: Optional[int]
    start_date: Optional[date]
    end_date: Optional[date]
    dnri_subdirection: Optional[str]
    responsible_area: Optional[str]
    interacting_area: Optional[str]
    required_resource: Optional[str]
    project_weight_pct: Optional[float]
    target_pct_2025: Optional[float]
    target_pct_2026: Optional[float]
    executed_pct_2026: Optional[float]
    validation_status: Optional[str]
    cutoff_date: Optional[date]
    nro_dias: Optional[int]
    nro_meses: Optional[int]
    dias_fecha_limite: Optional[int]
    total_target_pct_2025: Optional[float]
    weighted_executed_pct: Optional[float]
    mes: Optional[int]
    avance_proyectado: Optional[float]
    avance_efectivo: Optional[float]
    responsible_role: Optional[str]
    coordinator_role: Optional[str]
    assignments: List[ParsedAssignment] = field(default_factory=list)


@dataclass
class ParsedProject:
    plan_year: int
    plan_type: str
    item_number: Optional[int]
    name: str
    category_l1: Optional[str]
    category_l2: Optional[str]
    weight_total: Optional[float]
    weight_2025: Optional[float]
    weight_2026: Optional[float]
    sheet_factor: Optional[float]
    activities: List[ParsedActivity] = field(default_factory=list)


@dataclass
class ImportStats:
    sheets_processed: List[str] = field(default_factory=list)
    categories_created: int = 0
    categories_reused: int = 0
    projects_created: int = 0
    projects_updated: int = 0
    projects_deleted: int = 0
    activities_created: int = 0
    activities_updated: int = 0
    assignments_total: int = 0
    assignments_linked: int = 0
    assignments_unlinked: int = 0
    rows_skipped: int = 0
    warnings: List[str] = field(default_factory=list)
    projects_by_plan_type: Counter = field(default_factory=Counter)
    activities_by_plan_type: Counter = field(default_factory=Counter)
    activities_by_subdirection: Counter = field(default_factory=Counter)
    assignments_by_type: Counter = field(default_factory=Counter)


# ----------------------------------------------------------- parseo de hoja
def _is_subcategory_row(
    cell: Cell,
    text: str,
    prev_row_was_l1: bool,
    l1_style_sig: Optional[Tuple[Optional[str], Optional[float], bool]],
) -> bool:
    if prev_row_was_l1:
        return True
    indent = getattr(cell.alignment, "indent", 0) or 0
    if indent > 0:
        return True
    letters = [ch for ch in text if ch.isalpha()]
    if letters and not text.isupper() and l1_style_sig is not None:
        return True
    if l1_style_sig is not None:
        sig = (
            get_fill_rgb(cell),
            getattr(cell.font, "sz", None),
            bool(getattr(cell.font, "b", False)),
        )
        if sig != l1_style_sig and (not sig[2] or (sig[1] or 11) < (l1_style_sig[1] or 11)):
            return True
    return False


def parse_sheet(
    ws: Worksheet,
    plan_year: int,
    plan_type: str,
    matcher: UserMatcher,
    stats: ImportStats,
) -> List[ParsedProject]:
    hmap = detect_headers(ws, plan_type)
    merged = MergedLookup(ws, hmap.max_data_col)
    cols = hmap.cols

    col_no = cols.get("item_number", 1)
    col_proj = cols["project_name"]
    col_desc = cols["description"]
    col_start = cols.get("start_date")
    col_end = cols.get("end_date")

    current_l1: Optional[str] = None
    current_l2: Optional[str] = None
    prev_row_was_l1 = False
    l1_style_sig: Optional[Tuple[Optional[str], Optional[float], bool]] = None

    projects: List[ParsedProject] = []
    project_by_key: Dict[Tuple[Any, ...], ParsedProject] = {}

    for r in range(hmap.header_row + 1, ws.max_row + 1):
        raw_no_direct = ws.cell(r, col_no).value
        raw_proj_direct = ws.cell(r, col_proj).value
        raw_desc_direct = ws.cell(r, col_desc).value

        if norm_header(raw_proj_direct) in FOOTER_TOKENS or norm_header(raw_no_direct) in FOOTER_TOKENS:
            break

        no_num_direct = parse_int(raw_no_direct)
        start_direct = parse_date(ws.cell(r, col_start).value) if col_start else None
        end_direct = parse_date(ws.cell(r, col_end).value) if col_end else None

        is_banner = merged.is_horizontal_banner(r, col_proj) or (
            no_num_direct is None
            and raw_proj_direct is not None
            and raw_desc_direct is None
            and start_direct is None
            and end_direct is None
        )
        if is_banner and no_num_direct is None:
            banner_cell = merged.cell(ws, r, col_proj)
            banner_text = clean_str(banner_cell.value, max_len=200)
            if banner_text and norm_header(banner_text) not in FOOTER_TOKENS:
                if current_l1 is not None and _is_subcategory_row(
                    banner_cell, banner_text, prev_row_was_l1, l1_style_sig
                ):
                    current_l2 = banner_text
                    prev_row_was_l1 = False
                else:
                    current_l1 = banner_text
                    current_l2 = None
                    prev_row_was_l1 = True
                    if l1_style_sig is None:
                        l1_style_sig = (
                            get_fill_rgb(banner_cell),
                            getattr(banner_cell.font, "sz", None),
                            bool(getattr(banner_cell.font, "b", False)),
                        )
            continue

        prev_row_was_l1 = False

        desc = clean_str(merged.value(ws, r, col_desc))
        proj_name = clean_str(merged.value(ws, r, col_proj))
        item_num = parse_int(merged.value(ws, r, col_no))

        if not desc or not proj_name:
            if any(ws.cell(r, c).value is not None for c in range(1, min(hmap.max_data_col, 15) + 1)):
                stats.rows_skipped += 1
            continue

        # Pesos literales del proyecto (NULL si vacíos o no existen en la hoja)
        w_total = parse_number_opt(merged.value(ws, r, cols["weight_total"])) if "weight_total" in cols else None
        w_2025 = parse_number_opt(merged.value(ws, r, cols["weight_2025"])) if "weight_2025" in cols else None
        w_2026 = parse_number_opt(merged.value(ws, r, cols["weight_2026"])) if "weight_2026" in cols else None

        proj_key = (item_num, norm_key(proj_name))
        project = project_by_key.get(proj_key)
        if project is None:
            project = ParsedProject(
                plan_year=plan_year,
                plan_type=plan_type,
                item_number=item_num,
                name=proj_name,
                category_l1=current_l1,
                category_l2=current_l2,
                weight_total=w_total,
                weight_2025=w_2025,
                weight_2026=w_2026,
                sheet_factor=hmap.sheet_factor,
            )
            project_by_key[proj_key] = project
            projects.append(project)

        # Campos literales de la actividad (sin defaults inventados)
        expected_product = clean_str(merged.value(ws, r, cols["expected_product"])) if "expected_product" in cols else None
        working_days = parse_int(ws.cell(r, cols["working_days"]).value) if "working_days" in cols else None
        start_d = parse_date(ws.cell(r, col_start).value) if col_start else None
        end_d = parse_date(ws.cell(r, col_end).value) if col_end else None

        nro_dias = parse_int(ws.cell(r, cols["nro_dias"]).value) if "nro_dias" in cols else None
        nro_meses = parse_int(ws.cell(r, cols["nro_meses"]).value) if "nro_meses" in cols else None
        dias_fecha_limite = parse_int(ws.cell(r, cols["dias_fecha_limite"]).value) if "dias_fecha_limite" in cols else None

        subdirection = clean_str(merged.value(ws, r, cols["dnri_subdirection"])) if "dnri_subdirection" in cols else None
        responsible_area = clean_str(merged.value(ws, r, cols["responsible_area"]), max_len=100) if "responsible_area" in cols else None
        interacting_area = clean_str(merged.value(ws, r, cols["interacting_area"]), max_len=150) if "interacting_area" in cols else None
        required_resource = clean_str(merged.value(ws, r, cols["required_resource"]), max_len=100) if "required_resource" in cols else None

        p_weight_pct = parse_number_opt(ws.cell(r, cols["project_weight_pct"]).value) if "project_weight_pct" in cols else None
        target_2025 = parse_number_opt(ws.cell(r, cols["target_pct_2025"]).value) if "target_pct_2025" in cols else None
        total_target_2025 = (
            parse_number_opt(merged.value(ws, r, cols["total_target_pct_2025"]))
            if "total_target_pct_2025" in cols
            else None
        )
        target_2026 = parse_number_opt(ws.cell(r, cols["target_pct_2026"]).value) if "target_pct_2026" in cols else None
        executed_2026 = parse_number_opt(ws.cell(r, cols["executed_pct_2026"]).value) if "executed_pct_2026" in cols else None

        # weighted_executed_pct es un valor por PROYECTO: solo se guarda en la primera actividad
        is_first_activity = len(project.activities) == 0
        weighted_exec = (
            parse_number_opt(merged.value(ws, r, hmap.weighted_executed_col))
            if (is_first_activity and hmap.weighted_executed_col is not None)
            else None
        )

        # Validación literal (NULL si está vacía; nunca se inventa 'Pendiente')
        validation_st = clean_str(ws.cell(r, cols["validation_status"]).value) if "validation_status" in cols else None
        mes_val = parse_int(ws.cell(r, cols["mes"]).value) if "mes" in cols else None
        av_proy = parse_number_opt(ws.cell(r, cols["avance_proyectado"]).value) if "avance_proyectado" in cols else None
        av_efec = parse_number_opt(ws.cell(r, cols["avance_efectivo"]).value) if "avance_efectivo" in cols else None

        # Roles literales (siempre se guardan aunque las columnas de nombres estén vacías)
        responsible_role_raw = clean_str(merged.value(ws, r, cols["role_responsable"])) if "role_responsable" in cols else None
        coordinator_role_raw = clean_str(merged.value(ws, r, cols["role_coordinador"])) if "role_coordinador" in cols else None

        cutoff_d: Optional[date] = None
        if hmap.cutoff_date_col is not None:
            cutoff_d = parse_date(ws.cell(r, hmap.cutoff_date_col).value)

        # Asignaciones múltiples
        assignments: List[ParsedAssignment] = []
        seen_asg: set[Tuple[str, str]] = set()

        def _add_assignment(name: str, role: Optional[str], asg_type: str) -> None:
            k = (asg_type, norm_key(name))
            if not k[1] or k in seen_asg:
                return
            seen_asg.add(k)
            uid = matcher.match(name) if asg_type != "subdireccion" else None
            assignments.append(
                ParsedAssignment(
                    person_name=name[:150],
                    role_title=(role[:150] if role else None),
                    assignment_type=asg_type,
                    user_id=uid,
                )
            )

        resp_roles = split_multiline(responsible_role_raw)
        resp_names = split_multiline(merged.value(ws, r, cols["names_responsable"])) if "names_responsable" in cols else []
        for idx, name in enumerate(resp_names):
            role = resp_roles[idx] if idx < len(resp_roles) else (resp_roles[-1] if resp_roles else None)
            _add_assignment(name, role, "responsable")

        if hmap.extra_responsible_col is not None:
            extra_names = split_multiline(ws.cell(r, hmap.extra_responsible_col).value)
            for name in extra_names:
                _add_assignment(name, None, "responsable_corte")

        coord_roles = split_multiline(coordinator_role_raw)
        coord_names = split_multiline(merged.value(ws, r, cols["names_coordinador"])) if "names_coordinador" in cols else []
        for idx, name in enumerate(coord_names):
            role = coord_roles[idx] if idx < len(coord_roles) else (coord_roles[-1] if coord_roles else None)
            _add_assignment(name, role, "coordinador")

        for sub_line in split_multiline(subdirection):
            _add_assignment(sub_line, "Subdirección DNRI", "subdireccion")

        act = ParsedActivity(
            sort_order=len(project.activities) + 1,
            description=desc,
            expected_product=expected_product,
            working_days=working_days,
            start_date=start_d,
            end_date=end_d,
            dnri_subdirection=subdirection,
            responsible_area=responsible_area,
            interacting_area=interacting_area,
            required_resource=required_resource,
            project_weight_pct=p_weight_pct,
            target_pct_2025=target_2025,
            target_pct_2026=target_2026,
            executed_pct_2026=executed_2026,
            validation_status=validation_st,
            cutoff_date=cutoff_d,
            nro_dias=nro_dias,
            nro_meses=nro_meses,
            dias_fecha_limite=dias_fecha_limite,
            total_target_pct_2025=total_target_2025,
            weighted_executed_pct=weighted_exec,
            mes=mes_val,
            avance_proyectado=av_proy,
            avance_efectivo=av_efec,
            responsible_role=responsible_role_raw,
            coordinator_role=coordinator_role_raw,
            assignments=assignments,
        )
        project.activities.append(act)

    return projects


# --------------------------------------------------------- persistencia BD
def get_or_create_category(
    db: Session,
    cache: Dict[Tuple[str, Optional[int]], WorkPlanCategory],
    name: str,
    parent_id: Optional[int],
    sort_order: int,
    stats: ImportStats,
) -> WorkPlanCategory:
    key = (norm_key(name), parent_id)
    existing = cache.get(key)
    if existing is not None:
        stats.categories_reused += 1
        return existing

    cat = WorkPlanCategory(name=name[:200], parent_id=parent_id, sort_order=sort_order)
    db.add(cat)
    db.flush()
    cache[key] = cat
    stats.categories_created += 1
    return cat


def persist_projects(
    db: Session,
    plan_year: int,
    plan_type: str,
    parsed_projects: Sequence[ParsedProject],
    replace: bool,
    stats: ImportStats,
) -> None:
    if replace:
        res = db.execute(
            delete(WorkPlanProject).where(
                WorkPlanProject.plan_year == plan_year,
                WorkPlanProject.plan_type == plan_type,
            )
        )
        stats.projects_deleted += int(res.rowcount or 0)
        db.flush()
        db.expire_all()

    existing_cats = db.scalars(select(WorkPlanCategory)).all()
    cat_cache: Dict[Tuple[str, Optional[int]], WorkPlanCategory] = {
        (norm_key(c.name), c.parent_id): c for c in existing_cats
    }
    next_cat_order = max((c.sort_order for c in existing_cats), default=0) + 1

    existing_projs = db.scalars(
        select(WorkPlanProject)
        .options(selectinload(WorkPlanProject.activities).selectinload(WorkPlanActivity.assignments))
        .where(
            WorkPlanProject.plan_year == plan_year,
            WorkPlanProject.plan_type == plan_type,
        )
    ).all()
    by_item: Dict[int, WorkPlanProject] = {
        p.item_number: p for p in existing_projs if p.item_number is not None
    }
    by_name: Dict[str, WorkPlanProject] = {norm_key(p.name): p for p in existing_projs}

    for pp in parsed_projects:
        category_id: Optional[int] = None
        if pp.category_l1:
            l1 = get_or_create_category(db, cat_cache, pp.category_l1, None, next_cat_order, stats)
            next_cat_order += 1
            category_id = l1.id
            if pp.category_l2:
                l2 = get_or_create_category(db, cat_cache, pp.category_l2, l1.id, next_cat_order, stats)
                next_cat_order += 1
                category_id = l2.id

        db_proj: Optional[WorkPlanProject] = None
        if pp.item_number is not None and pp.item_number in by_item:
            db_proj = by_item[pp.item_number]
        elif norm_key(pp.name) in by_name:
            db_proj = by_name[norm_key(pp.name)]

        if db_proj is None:
            db_proj = WorkPlanProject(
                plan_year=pp.plan_year,
                plan_type=pp.plan_type,
                item_number=pp.item_number,
                category_id=category_id,
                name=pp.name,
                weight_total=pp.weight_total,
                weight_2025=pp.weight_2025,
                weight_2026=pp.weight_2026,
                sheet_factor=pp.sheet_factor,
                alert_flag=None,
            )
            db.add(db_proj)
            db.flush()
            stats.projects_created += 1
            if db_proj.item_number is not None:
                by_item[db_proj.item_number] = db_proj
            by_name[norm_key(db_proj.name)] = db_proj
        else:
            db_proj.item_number = pp.item_number
            db_proj.category_id = category_id
            db_proj.name = pp.name
            db_proj.weight_total = pp.weight_total
            db_proj.weight_2025 = pp.weight_2025
            db_proj.weight_2026 = pp.weight_2026
            db_proj.sheet_factor = pp.sheet_factor
            db_proj.alert_flag = None
            db_proj.updated_at = datetime.now()
            stats.projects_updated += 1

        stats.projects_by_plan_type[plan_type] += 1

        existing_acts = list(db_proj.activities or [])
        act_by_order_desc = {(a.sort_order, norm_key(a.description)): a for a in existing_acts}
        act_by_desc: Dict[str, List[WorkPlanActivity]] = {}
        for a in existing_acts:
            act_by_desc.setdefault(norm_key(a.description), []).append(a)

        for pa in pp.activities:
            dkey = norm_key(pa.description)
            db_act = act_by_order_desc.get((pa.sort_order, dkey))
            if db_act is None:
                same_desc = act_by_desc.get(dkey, [])
                if len(same_desc) == 1:
                    db_act = same_desc[0]

            if db_act is None:
                db_act = WorkPlanActivity(
                    project_id=db_proj.id,
                    description=pa.description,
                    expected_product=pa.expected_product,
                    working_days=pa.working_days,
                    start_date=pa.start_date,
                    end_date=pa.end_date,
                    dnri_subdirection=pa.dnri_subdirection,
                    responsible_area=pa.responsible_area,
                    interacting_area=pa.interacting_area,
                    required_resource=pa.required_resource,
                    project_weight_pct=pa.project_weight_pct,
                    target_pct_2025=pa.target_pct_2025,
                    target_pct_2026=pa.target_pct_2026,
                    executed_pct_2026=pa.executed_pct_2026,
                    validation_status=pa.validation_status,
                    cutoff_date=pa.cutoff_date,
                    sort_order=pa.sort_order,
                    nro_dias=pa.nro_dias,
                    nro_meses=pa.nro_meses,
                    dias_fecha_limite=pa.dias_fecha_limite,
                    total_target_pct_2025=pa.total_target_pct_2025,
                    weighted_executed_pct=pa.weighted_executed_pct,
                    mes=pa.mes,
                    avance_proyectado=pa.avance_proyectado,
                    avance_efectivo=pa.avance_efectivo,
                    responsible_role=pa.responsible_role,
                    coordinator_role=pa.coordinator_role,
                )
                db.add(db_act)
                db.flush()
                stats.activities_created += 1
            else:
                db_act.description = pa.description
                db_act.expected_product = pa.expected_product
                db_act.working_days = pa.working_days
                db_act.start_date = pa.start_date
                db_act.end_date = pa.end_date
                db_act.dnri_subdirection = pa.dnri_subdirection
                db_act.responsible_area = pa.responsible_area
                db_act.interacting_area = pa.interacting_area
                db_act.required_resource = pa.required_resource
                db_act.project_weight_pct = pa.project_weight_pct
                db_act.target_pct_2025 = pa.target_pct_2025
                db_act.target_pct_2026 = pa.target_pct_2026
                db_act.executed_pct_2026 = pa.executed_pct_2026
                db_act.validation_status = pa.validation_status
                db_act.cutoff_date = pa.cutoff_date
                db_act.sort_order = pa.sort_order
                db_act.nro_dias = pa.nro_dias
                db_act.nro_meses = pa.nro_meses
                db_act.dias_fecha_limite = pa.dias_fecha_limite
                db_act.total_target_pct_2025 = pa.total_target_pct_2025
                db_act.weighted_executed_pct = pa.weighted_executed_pct
                db_act.mes = pa.mes
                db_act.avance_proyectado = pa.avance_proyectado
                db_act.avance_efectivo = pa.avance_efectivo
                db_act.responsible_role = pa.responsible_role
                db_act.coordinator_role = pa.coordinator_role
                db_act.updated_at = datetime.now()
                db_act.assignments.clear()
                db.flush()
                stats.activities_updated += 1

            stats.activities_by_plan_type[plan_type] += 1
            sub_label = pa.dnri_subdirection.replace("\n", " / ") if pa.dnri_subdirection else "(vacío)"
            stats.activities_by_subdirection[sub_label] += 1

            for asg in pa.assignments:
                db_act.assignments.append(
                    WorkPlanAssignment(
                        user_id=asg.user_id,
                        person_name=asg.person_name,
                        role_title=asg.role_title,
                        assignment_type=asg.assignment_type,
                    )
                )
                stats.assignments_total += 1
                stats.assignments_by_type[asg.assignment_type] += 1
                if asg.user_id is not None:
                    stats.assignments_linked += 1
                elif asg.assignment_type != "subdireccion":
                    stats.assignments_unlinked += 1


# --------------------------------------------------------------- ejecución CLI
def resolve_target_sheets(
    available_sheets: Sequence[str],
    requested_sheet: Optional[str],
) -> List[Tuple[str, str]]:
    avail_by_norm = {norm_key(s): s for s in available_sheets}
    targets: List[Tuple[str, str]] = []

    if requested_sheet:
        req_norm = norm_key(requested_sheet)
        for sheet_name, ptype in SHEET_SPECS:
            if req_norm in {norm_key(sheet_name), norm_key(ptype)}:
                actual = avail_by_norm.get(norm_key(sheet_name))
                if actual:
                    return [(actual, ptype)]
                raise ValueError(f"La hoja '{sheet_name}' no existe en el libro Excel.")
        raise ValueError(
            f"Hoja '{requested_sheet}' no reconocida. Use una de: "
            + ", ".join(f"'{s}' ({t})" for s, t in SHEET_SPECS)
        )

    for sheet_name, ptype in SHEET_SPECS:
        actual = avail_by_norm.get(norm_key(sheet_name))
        if actual:
            targets.append((actual, ptype))
    if not targets:
        raise ValueError("El archivo Excel no contiene ninguna de las 3 hojas esperadas.")
    return targets


def print_report(
    file_path: Path,
    year: int,
    dry_run: bool,
    replace: bool,
    stats: ImportStats,
    per_sheet_summary: List[dict],
) -> None:
    mode = "DRY-RUN (sin cambios en BD)" if dry_run else "IMPORTACIÓN REAL (commit)"
    print("=" * 76)
    print(f"SIGED — Importador Plan de Trabajo {year} | {mode}")
    print(f"Archivo : {file_path}")
    print(f"Replace : {'Sí' if replace else 'No (modo idempotente)'}")
    print("-" * 76)
    print("Conteos por plan_type:")
    for item in per_sheet_summary:
        sf_txt = f"{item['sheet_factor']:.6f}" if item["sheet_factor"] is not None else "NULL"
        w26_txt = f"{item['sum_weight_2026']:.6f}" if item["sum_weight_2026"] is not None else "NULL"
        we_txt = f"{item['sum_weighted_executed']:.6f}" if item["sum_weighted_executed"] is not None else "NULL"
        ap_txt = f"{item['sum_avance_proyectado']:.6f}" if item["sum_avance_proyectado"] is not None else "NULL"
        ae_txt = f"{item['sum_avance_efectivo']:.6f}" if item["sum_avance_efectivo"] is not None else "NULL"
        print(
            f"  • {item['plan_type']} ({item['sheet']}): "
            f"{item['projects']} proyectos, {item['activities']} actividades | "
            f"sheet_factor={sf_txt}, Σw2026={w26_txt}, Σpond_ej={we_txt}, Σproy={ap_txt}, Σefec={ae_txt}"
        )
    print("-" * 76)
    print(f"Categorías     : {stats.categories_created} creadas / {stats.categories_reused} reutilizadas")
    print(
        f"Proyectos      : {stats.projects_created} creados / {stats.projects_updated} actualizados"
        + (f" / {stats.projects_deleted} eliminados (--replace)" if stats.projects_deleted else "")
    )
    print(f"Actividades    : {stats.activities_created} creadas / {stats.activities_updated} actualizadas")
    print(
        f"Asignaciones   : {stats.assignments_total} total "
        f"(enlazadas a users: {stats.assignments_linked}, sin user_id: {stats.assignments_unlinked})"
    )
    if stats.assignments_by_type:
        by_t = ", ".join(f"{k}: {v}" for k, v in sorted(stats.assignments_by_type.items()))
        print(f"  por tipo     : {by_t}")
    print(f"Filas omitidas : {stats.rows_skipped}")
    print("-" * 76)
    print("Actividades por dnri_subdirection (valores reales):")
    for sub_val, count in sorted(
        stats.activities_by_subdirection.items(), key=lambda kv: (-kv[1], kv[0])
    ):
        print(f"  • {sub_val}: {count}")
    if stats.warnings:
        print("-" * 76)
        print(f"Advertencias ({len(stats.warnings)}):")
        for w in stats.warnings[:20]:
            print(f"  ! {w}")
    print("=" * 76)


def run_import(
    file_path: Path,
    year: int = 2026,
    sheet: Optional[str] = None,
    dry_run: bool = False,
    replace: bool = False,
) -> ImportStats:
    if not file_path.exists():
        raise FileNotFoundError(f"Archivo Excel no encontrado: {file_path}")

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", UserWarning)
        wb = openpyxl.load_workbook(str(file_path), data_only=True)

    targets = resolve_target_sheets(wb.sheetnames, sheet)
    stats = ImportStats()
    per_sheet_summary: List[dict] = []

    db: Session = SessionLocal()
    try:
        users = list(db.scalars(select(User)).all())
        matcher = UserMatcher(users)

        for sheet_name, plan_type in targets:
            ws = wb[sheet_name]
            parsed = parse_sheet(ws, plan_year=year, plan_type=plan_type, matcher=matcher, stats=stats)
            stats.sheets_processed.append(sheet_name)

            acts = [a for p in parsed for a in p.activities]
            w26_vals = [p.weight_2026 for p in parsed if p.weight_2026 is not None]
            # weighted_executed_pct se guarda una sola vez por proyecto (en la primera actividad)
            we_vals = [
                next((a.weighted_executed_pct for a in p.activities if a.weighted_executed_pct is not None), None)
                for p in parsed
            ]
            we_present = [v for v in we_vals if v is not None]
            ap_vals = [a.avance_proyectado for a in acts if a.avance_proyectado is not None]
            ae_vals = [a.avance_efectivo for a in acts if a.avance_efectivo is not None]
            sheet_factor = parsed[0].sheet_factor if parsed else None

            per_sheet_summary.append(
                {
                    "sheet": sheet_name,
                    "plan_type": plan_type,
                    "projects": len(parsed),
                    "activities": len(acts),
                    "sheet_factor": sheet_factor,
                    "sum_weight_2026": sum(w26_vals) if w26_vals else None,
                    "sum_weighted_executed": sum(we_present) if we_present else None,
                    "sum_avance_proyectado": sum(ap_vals) if ap_vals else None,
                    "sum_avance_efectivo": sum(ae_vals) if ae_vals else None,
                }
            )

            persist_projects(
                db=db,
                plan_year=year,
                plan_type=plan_type,
                parsed_projects=parsed,
                replace=replace,
                stats=stats,
            )

        if dry_run:
            db.rollback()
        else:
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print_report(file_path, year, dry_run, replace, stats, per_sheet_summary)
    return stats


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Importador CLI idempotente del Plan de Trabajo 2026 (valores literales Excel)."
    )
    parser.add_argument(
        "--file",
        required=True,
        help='Ruta al archivo .xlsx (ej. "3 Evaluación_RMMM_IESS_Consolidado 23 ene 26 (Reparado).xlsx").',
    )
    parser.add_argument("--year", type=int, default=2026, help="Año del plan (default: 2026).")
    parser.add_argument(
        "--sheet",
        default=None,
        help="Hoja específica o plan_type opcional ('Plan de Trabajo 2026', 'Levantamiento Plan Trabajo 2026', 'Plan de Acción 2026').",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Ejecuta el parseo en transacción revertida sin guardar cambios en BD.",
    )
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Elimina únicamente los registros existentes de (plan_year, plan_type) antes de insertar.",
    )
    return parser


def main() -> None:
    args = build_arg_parser().parse_args()
    run_import(
        file_path=Path(args.file),
        year=args.year,
        sheet=args.sheet,
        dry_run=args.dry_run,
        replace=args.replace,
    )


if __name__ == "__main__":
    main()
