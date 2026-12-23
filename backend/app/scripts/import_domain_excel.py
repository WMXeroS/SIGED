"""
Importación fiel desde Excel (.xlsx) para SIGED con soporte por dominio de riesgo
("Operativo" | "Continuidad" | "Financiero").

Uso:
    cd backend

    # Cargar Financiero SIN borrar Operativo:
    python -m app.scripts.import_excel "Dashboard RF V.2 (Noviembre 2026).xlsx" --domain Financiero

    # Cargar Continuidad SIN borrar Operativo ni Financiero:
    python -m app.scripts.import_excel "Dashboard RC V.2 (Noviembre 2026).xlsx" --domain Continuidad

    # Solo si algún día quieres borrar TODO y reimportar Operativo desde cero:
    python -m app.scripts.import_excel "Dashboard RO V.2 (Noviembre 2026).xlsx" --domain Operativo --reset
"""

import argparse
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

from openpyxl import load_workbook
from sqlalchemy import delete, select, text, update
from sqlalchemy.orm import Session

from app.core.database import Base, IS_SQLITE, SessionLocal, engine
from app.core.security import (
    default_permissions_for_profile,
    generate_base_username,
    get_password_hash,
)
from app.models.activity import Activity, EvaluationHistory, ExportHistory
from app.models.catalog import (
    MacroActivityCatalog,
    OriginCatalog,
    PointRule,
    RoleCatalog,
    TeamCatalog,
)
from app.models.user import User
from app.scripts.seed import seed_database
from app.services.metrics_engine import get_or_create_point_rules, recalculate_all_history

STAFF_USERNAMES = ("admin", "subdirectora", "director")


def _norm_text(val: Any) -> str:
    text_val = str(val or "").strip().lower()
    text_val = unicodedata.normalize("NFKD", text_val)
    text_val = "".join(ch for ch in text_val if not unicodedata.combining(ch))
    return " ".join(text_val.split())


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    return " ".join(str(val).strip().split())


def _parse_date(val: Any) -> Optional[date]:
    if val is None or val == "":
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    raw = str(val).strip()
    if not raw or raw.lower() in {"pendiente", "n/a", "na", "-", "none"}:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(raw[:10], fmt).date()
        except ValueError:
            continue
    return None


def _parse_float(val: Any) -> Optional[float]:
    if val is None or val == "":
        return None
    if isinstance(val, (int, float)):
        return float(val)
    raw = str(val).strip().replace(",", ".").replace("%", "")
    if not raw or raw.lower() in {"pendiente", "n/a", "na", "-", "#div/0!", "#value!", "#ref!"}:
        return None
    try:
        return float(raw)
    except ValueError:
        return None


def _normalize_excel_status(val: Any) -> str:
    norm = _norm_text(val)
    if "terminado" in norm:
        return "Terminado"
    if "retras" in norm or "atras" in norm:
        return "Retrasado"
    if "proceso" in norm:
        return "En Proceso"
    return "Terminado"


def _find_sheet(wb, prefixes: Tuple[str, ...]):
    for name in wb.sheetnames:
        norm = _norm_text(name)
        for pref in prefixes:
            if norm == pref or norm.startswith(pref):
                return wb[name]
    return None


def _resolve_excel_path(raw_path: str) -> Path:
    p = Path(raw_path)
    if p.exists():
        return p
    backend_dir = Path(__file__).resolve().parents[2]
    for candidate in (backend_dir / raw_path, backend_dir.parent / raw_path):
        if candidate.exists():
            return candidate
    raise FileNotFoundError(f"No se encontró el archivo Excel: {raw_path}")


def _ensure_schema_columns() -> None:
    """Asegura compatibilidad de esquema en PostgreSQL antes de importar."""
    Base.metadata.create_all(bind=engine)
    if not IS_SQLITE:
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN IF NOT EXISTS is_staff_only BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN IF NOT EXISTS risk_domain VARCHAR(30) NOT NULL DEFAULT 'Operativo'"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE activities "
                    "ALTER COLUMN due_date DROP NOT NULL"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE activities "
                    "ADD COLUMN IF NOT EXISTS is_historical_import BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE activities "
                    "ADD COLUMN IF NOT EXISTS risk_domain VARCHAR(30) NOT NULL DEFAULT 'Operativo'"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE catalog_macro_activities "
                    "ADD COLUMN IF NOT EXISTS sub_group VARCHAR(120)"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE catalog_macro_activities "
                    "ALTER COLUMN name TYPE VARCHAR(300)"
                )
            )
            conn.execute(
                text(
                    "ALTER TABLE activities "
                    "ALTER COLUMN macro_activity TYPE VARCHAR(300)"
                )
            )


def _reset_non_staff_data(db: Session) -> None:
    """Limpia actividades, evaluaciones, exportaciones, macro-actividades y usuarios no administrativos."""
    db.execute(delete(EvaluationHistory))
    db.execute(delete(Activity))
    db.execute(delete(ExportHistory))
    db.execute(delete(MacroActivityCatalog))
    db.execute(update(PointRule).values(updated_by_id=None))
    db.execute(delete(User).where(User.username.notin_(STAFF_USERNAMES)))
    db.commit()


def _ensure_simple_catalog(
    db: Session,
    model_cls,
    cache: Dict[str, str],
    name: str,
) -> Tuple[str, bool]:
    clean = _clean_str(name)
    if not clean:
        return "", False
    key = _norm_text(clean)
    if key in cache:
        return cache[key], False
    obj = model_cls(name=clean, active=True)
    db.add(obj)
    db.flush()
    cache[key] = clean
    return clean, True


def _ensure_macro_catalog(
    db: Session,
    cache: Dict[str, MacroActivityCatalog],
    name: str,
    sub_group: Optional[str] = None,
) -> Tuple[str, bool]:
    clean = _clean_str(name)
    if not clean:
        return "", False
    key = _norm_text(clean)
    existing = cache.get(key)
    if existing is not None:
        if sub_group and not existing.sub_group:
            existing.sub_group = sub_group
            if not existing.description:
                existing.description = sub_group
        return existing.name, False
    obj = MacroActivityCatalog(
        name=clean,
        sub_group=sub_group,
        description=sub_group,
        active=True,
    )
    db.add(obj)
    db.flush()
    cache[key] = obj
    return clean, True


def _ensure_gestor_user(
    db: Session,
    users_by_norm_name: Dict[str, User],
    existing_usernames: set[str],
    default_password_hash: str,
    full_name: str,
    role_name: str,
    team_name: str,
    risk_domain: str,
) -> Tuple[User, bool]:
    clean_name = _clean_str(full_name)
    norm_key = _norm_text(clean_name)
    existing = users_by_norm_name.get(norm_key)
    if existing is not None:
        return existing, False

    base = generate_base_username(clean_name)
    candidate = base
    suffix = 2
    while candidate in existing_usernames:
        candidate = f"{base}{suffix}"
        suffix += 1

    user = User(
        full_name=clean_name,
        username=candidate,
        password_hash=default_password_hash,
        profile="gestor",
        role_name=_clean_str(role_name) or "Analista 1",
        team_name=_clean_str(team_name) or risk_domain,
        risk_domain=risk_domain,
        weekly_goal_hours=40.0,
        active=True,
        is_staff_only=False,
        permissions=default_permissions_for_profile("gestor"),
    )
    db.add(user)
    db.flush()
    users_by_norm_name[norm_key] = user
    existing_usernames.add(candidate)
    return user, True


def import_excel_file(
    file_path: str,
    risk_domain: str = "Operativo",
    reset_before_import: bool = False,
) -> Dict[str, Any]:
    resolved_path = _resolve_excel_path(file_path)
    _ensure_schema_columns()

    wb = load_workbook(filename=str(resolved_path), data_only=True, read_only=True)
    ws_catalogs = _find_sheet(wb, ("catalogo",))
    ws_panel = _find_sheet(wb, ("panel de control",))

    if ws_catalogs is None:
        raise ValueError(
            f"No se encontró la hoja 'Catálogo' / 'catalogos'. Hojas disponibles: {wb.sheetnames}"
        )
    if ws_panel is None:
        raise ValueError(
            f"No se encontró la hoja 'Panel de control'. Hojas disponibles: {wb.sheetnames}"
        )

    db = SessionLocal()
    try:
        if reset_before_import:
            _reset_non_staff_data(db)

        seed_database(db, force=True)
        get_or_create_point_rules(db)

        roles_cache: Dict[str, str] = {
            _norm_text(r.name): r.name for r in db.scalars(select(RoleCatalog)).all()
        }
        teams_cache: Dict[str, str] = {
            _norm_text(t.name): t.name for t in db.scalars(select(TeamCatalog)).all()
        }
        origins_cache: Dict[str, str] = {
            _norm_text(o.name): o.name for o in db.scalars(select(OriginCatalog)).all()
        }
        macros_cache: Dict[str, MacroActivityCatalog] = {
            _norm_text(m.name): m for m in db.scalars(select(MacroActivityCatalog)).all()
        }

        all_users = db.scalars(select(User)).all()
        users_by_norm_name: Dict[str, User] = {
            _norm_text(u.full_name): u for u in all_users if not u.is_staff_only
        }
        existing_usernames: set[str] = {u.username.lower() for u in all_users}
        default_pwd_hash = get_password_hash("siged123")

        stats: Dict[str, Any] = {
            "catalogs_roles_created": 0,
            "catalogs_teams_created": 0,
            "catalogs_origins_created": 0,
            "catalogs_macros_air_created": 0,
            "catalogs_macros_raci_created": 0,
            "catalogs_macros_other_created": 0,
            "users_created": 0,
            "created_users_list": [],
            "activities_imported": 0,
            "activities_skipped_duplicate": 0,
            "activities_skipped_hours": 0,
            "activities_skipped_invalid_year": 0,
            "recalculated_total": 0,
        }

        # =====================================================================
        # 1. HOJA "Catálogo" / "catalogos" (desde fila 2)
        # =====================================================================
        for row in ws_catalogs.iter_rows(min_row=2, values_only=True):
            if not row:
                continue
            col_a = row[0] if len(row) > 0 else None
            col_b = row[1] if len(row) > 1 else None
            col_c = row[2] if len(row) > 2 else None
            col_d = row[3] if len(row) > 3 else None
            col_f = row[5] if len(row) > 5 else None
            col_g = row[6] if len(row) > 6 else None

            role_name = ""
            if col_b is not None and _clean_str(col_b):
                role_name, created = _ensure_simple_catalog(db, RoleCatalog, roles_cache, str(col_b))
                if created:
                    stats["catalogs_roles_created"] += 1

            team_name = ""
            if col_c is not None and _clean_str(col_c):
                team_name, created = _ensure_simple_catalog(db, TeamCatalog, teams_cache, str(col_c))
                if created:
                    stats["catalogs_teams_created"] += 1

            if col_d is not None and _clean_str(col_d):
                _, created = _ensure_simple_catalog(db, OriginCatalog, origins_cache, str(col_d))
                if created:
                    stats["catalogs_origins_created"] += 1

            if col_f is not None and _clean_str(col_f):
                _, created = _ensure_macro_catalog(
                    db, macros_cache, str(col_f), sub_group="Esquema de AIR"
                )
                if created:
                    stats["catalogs_macros_air_created"] += 1

            if col_g is not None and _clean_str(col_g):
                _, created = _ensure_macro_catalog(
                    db, macros_cache, str(col_g), sub_group="Matriz Raci"
                )
                if created:
                    stats["catalogs_macros_raci_created"] += 1

            if col_a is not None and _clean_str(col_a):
                user, created = _ensure_gestor_user(
                    db=db,
                    users_by_norm_name=users_by_norm_name,
                    existing_usernames=existing_usernames,
                    default_password_hash=default_pwd_hash,
                    full_name=str(col_a),
                    role_name=role_name or "Analista 1",
                    team_name=team_name or risk_domain,
                    risk_domain=risk_domain,
                )
                if created:
                    stats["users_created"] += 1
                    stats["created_users_list"].append(
                        f"{user.full_name} (@{user.username}, {user.role_name}, {user.team_name}, {user.risk_domain}, {user.weekly_goal_hours:.0f}h)"
                    )

        _, na_created = _ensure_macro_catalog(db, macros_cache, "NA", sub_group="General")
        if na_created:
            stats["catalogs_macros_other_created"] += 1

        # =====================================================================
        # 2. HOJA "Panel de Control" (fila 27 encabezados, fila 28+ datos)
        # =====================================================================
        header_row = next(ws_panel.iter_rows(min_row=27, max_row=27, values_only=True), None)
        if not header_row:
            raise ValueError("La fila 27 de 'Panel de Control' no contiene encabezados.")

        col_idx: Dict[str, int] = {}
        for idx, val in enumerate(header_row):
            h = _norm_text(val)
            if h == "fecha":
                col_idx["fecha"] = idx
            elif h == "nombre":
                col_idx["nombre"] = idx
            elif h == "rol":
                col_idx["rol"] = idx
            elif h == "equipo":
                col_idx["equipo"] = idx
            elif h in ("asignacion", "assignment"):
                col_idx["asignacion"] = idx
            elif h == "origen":
                col_idx["origen"] = idx
            elif h == "actividad":
                col_idx["actividad"] = idx
            elif h == "horas asignadas":
                col_idx["horas"] = idx
            elif h == "estado":
                col_idx["estado"] = idx
            elif h == "calidad":
                col_idx["calidad"] = idx
            elif h == "oportuno":
                col_idx["oportuno"] = idx

        def _cell(row_vals: tuple, key: str) -> Any:
            i = col_idx.get(key)
            if i is None or i >= len(row_vals):
                return None
            return row_vals[i]

        for row in ws_panel.iter_rows(min_row=28, values_only=True):
            if not row:
                break
            raw_fecha = _cell(row, "fecha")
            raw_nombre = _cell(row, "nombre")
            if raw_fecha is None and (raw_nombre is None or not _clean_str(raw_nombre)):
                break

            record_date = _parse_date(raw_fecha)
            nombre = _clean_str(raw_nombre)
            if record_date is None or not nombre:
                continue

            if record_date.year != 2026:
                stats["activities_skipped_invalid_year"] += 1
                continue

            assigned_hours = _parse_float(_cell(row, "horas"))
            if assigned_hours is None or assigned_hours <= 0:
                stats["activities_skipped_hours"] += 1
                continue

            rol_val = _clean_str(_cell(row, "rol")) or "Analista 1"
            equipo_val = _clean_str(_cell(row, "equipo")) or risk_domain
            origen_val = _clean_str(_cell(row, "origen")) or "Eventual"
            actividad_val = _clean_str(_cell(row, "actividad")) or "NA"
            asignacion_val = _clean_str(_cell(row, "asignacion")) or actividad_val
            estado_clean = _normalize_excel_status(_cell(row, "estado"))

            rol_clean, r_created = _ensure_simple_catalog(db, RoleCatalog, roles_cache, rol_val)
            if r_created:
                stats["catalogs_roles_created"] += 1

            eq_clean, t_created = _ensure_simple_catalog(db, TeamCatalog, teams_cache, equipo_val)
            if t_created:
                stats["catalogs_teams_created"] += 1

            orig_clean, o_created = _ensure_simple_catalog(db, OriginCatalog, origins_cache, origen_val)
            if o_created:
                stats["catalogs_origins_created"] += 1

            macro_clean, m_created = _ensure_macro_catalog(db, macros_cache, actividad_val)
            if m_created:
                stats["catalogs_macros_other_created"] += 1

            owner, u_created = _ensure_gestor_user(
                db=db,
                users_by_norm_name=users_by_norm_name,
                existing_usernames=existing_usernames,
                default_password_hash=default_pwd_hash,
                full_name=nombre,
                role_name=rol_clean,
                team_name=eq_clean,
                risk_domain=risk_domain,
            )
            if u_created:
                stats["users_created"] += 1
                stats["created_users_list"].append(
                    f"{owner.full_name} (@{owner.username}, {owner.role_name}, {owner.team_name}, {owner.risk_domain}, {owner.weekly_goal_hours:.0f}h)"
                )

            # Evitar duplicados si se vuelve a ejecutar el mismo archivo
            exists = db.scalar(
                select(Activity.id).where(
                    Activity.user_id == owner.id,
                    Activity.risk_domain == risk_domain,
                    Activity.record_date == record_date,
                    Activity.description == asignacion_val,
                )
            )
            if exists is not None:
                stats["activities_skipped_duplicate"] += 1
                continue

            quality_score = _parse_float(_cell(row, "calidad"))
            timeliness_score = _parse_float(_cell(row, "oportuno"))
            if quality_score is not None:
                quality_score = max(0.0, min(100.0, round(quality_score, 2)))
            if timeliness_score is not None:
                timeliness_score = max(0.0, min(100.0, round(timeliness_score, 2)))

            act = Activity(
                user_id=owner.id,
                risk_domain=risk_domain,
                record_date=record_date,
                origin=orig_clean,
                macro_activity=macro_clean,
                description=asignacion_val,
                priority="Normal",
                assigned_hours=round(assigned_hours, 2),
                due_date=None,
                actual_delivery=None,
                is_historical_import=True,
                status=estado_clean,
                quality_score=quality_score,
                timeliness_score=timeliness_score,
                latest_justification=None,
            )
            db.add(act)
            stats["activities_imported"] += 1

        db.flush()

        stats["recalculated_total"] = recalculate_all_history(db)
        db.commit()
        wb.close()

        # Resumen de verificación solo para el dominio importado
        users_map = {u.id: u for u in db.scalars(select(User)).all()}
        domain_acts = list(
            db.scalars(select(Activity).where(Activity.risk_domain == risk_domain)).all()
        )
        hrs_by_user: Dict[str, float] = defaultdict(float)
        cnt_by_user: Dict[str, int] = defaultdict(int)
        for a in domain_acts:
            uname = users_map[a.user_id].full_name if a.user_id in users_map else f"#{a.user_id}"
            hrs_by_user[uname] += a.assigned_hours
            cnt_by_user[uname] += 1

        print("=" * 72)
        print(f"[SIGED] Importación completada: {resolved_path.name} ({risk_domain})")
        print("=" * 72)
        print(f"Gestores nuevos creados:                 {stats['users_created']}")
        print(f"Actividades nuevas importadas:           {stats['activities_imported']}")
        print(f"Actividades omitidas (duplicadas):       {stats['activities_skipped_duplicate']}")
        print(f"Filas omitidas (año != 2026):            {stats['activities_skipped_invalid_year']}")
        print(f"Filas omitidas (horas <= 0):             {stats['activities_skipped_hours']}")
        print(f"Total actividades en '{risk_domain}':    {len(domain_acts)}")
        print("-" * 72)
        print(f"Horas por Persona ({risk_domain}):")
        for name, total_h in sorted(hrs_by_user.items(), key=lambda x: -x[1]):
            print(f"  - {name:<14} {total_h:>7.1f} h  ({cnt_by_user[name]} actividades)")
        print("=" * 72)
        return stats
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("file", help="Nombre o ruta del archivo Excel")
    parser.add_argument(
        "--domain",
        default="Operativo",
        choices=["Operativo", "Continuidad", "Financiero"],
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="PELIGRO: borra todas las actividades y gestores antes de importar",
    )
    args = parser.parse_args()
    import_excel_file(args.file, risk_domain=args.domain, reset_before_import=args.reset)
