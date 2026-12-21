from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.core.security import default_permissions_for_profile, get_password_hash
from app.models.catalog import (
    MacroActivityCatalog,
    OriginCatalog,
    RoleCatalog,
    TeamCatalog,
)
from app.models.user import User
from app.services.metrics_engine import get_or_create_point_rules

SEED_CATALOGS = {
    RoleCatalog: [
        ("Administrador", "Gestión integral de la plataforma SIGED"),
        ("Experto", "Líder técnico y revisor metodológico"),
        ("Analista 1", "Analista operativo de ejecución"),
        ("Analista 2", "Analista técnico de soporte y control"),
        ("Especialista", "Especialista estratégico y sectorial"),
    ],
    TeamCatalog: [
        ("Operativo", "Equipo de ejecución operativa y entregas técnicas"),
        ("Estratégico", "Equipo de planeación, análisis regulatorio y dirección"),
    ],
    OriginCatalog: [
        ("POA", "Plan Operativo Anual"),
        ("PAA", "Plan Anual de Adquisiciones"),
        ("Eventual", "Requerimiento institucional eventual o prioritario"),
    ],
    MacroActivityCatalog: [
        ("NA", "Actividad general sin macro-actividad específica"),
    ],
}


def seed_database(db: Session, force: bool = False) -> bool:
    """
    Inicializa los catálogos base, las reglas de puntos y únicamente las 3 cuentas
    administrativas (admin, subdirectora, director) marcadas con is_staff_only=True.
    No crea usuarios ni actividades ficticias.
    """
    existing_users = db.scalar(select(func.count(User.id))) or 0
    if existing_users > 0 and not force:
        return False

    # 1. Catálogos base institucionales
    for model_cls, entries in SEED_CATALOGS.items():
        for name, desc in entries:
            exists = db.scalar(select(model_cls).where(model_cls.name == name))
            if exists is None:
                kwargs = {"name": name, "description": desc, "active": True}
                if model_cls is MacroActivityCatalog:
                    kwargs["sub_group"] = "General"
                db.add(model_cls(**kwargs))

    # 2. Reglas de puntos por defecto
    get_or_create_point_rules(db)

    # 3. Únicamente las 3 cuentas administrativas (excluidas de rankings y gráficas de gestores)
    staff_users_spec = [
        ("Administrador SIGED", "admin", "admin123", "admin", "Administrador", "Estratégico", 40.0),
        ("Administrador 2", "admin2", "admin123", "admin", "Administrador", "Estratégico", 40.0),
        ("Subdirectora RO", "subdirectora", "siged123", "subdirectora", "Experto", "Estratégico", 40.0),
        ("Director RO", "director", "siged123", "director", "Especialista", "Estratégico", 40.0),
    ]

    for full_name, username, raw_pwd, profile, role_name, team_name, goal_h in staff_users_spec:
        user = db.scalar(select(User).where(User.username == username))
        if user is None:
            user = User(
                full_name=full_name,
                username=username,
                password_hash=get_password_hash(raw_pwd),
                profile=profile,
                role_name=role_name,
                team_name=team_name,
                weekly_goal_hours=goal_h,
                active=True,
                is_staff_only=True,
                permissions=default_permissions_for_profile(profile),
            )
            db.add(user)
        else:
            user.is_staff_only = True

    db.commit()
    return True


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seeded = seed_database(db, force=True)
        if seeded:
            print("[SIGED] Base inicializada con catálogos base y las 3 cuentas administrativas (is_staff_only=True).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
