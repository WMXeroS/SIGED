from contextlib import asynccontextmanager
from typing import Dict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import (
    activities,
    auth,
    catalogs,
    evaluations,
    exports,
    rules,
    users,
    work_plan,
)
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.models import (  # noqa: F401 - asegura registro de todas las tablas
    Activity,
    EvaluationHistory,
    ExportHistory,
    MacroActivityCatalog,
    OriginCatalog,
    PointRule,
    RoleCatalog,
    TeamCatalog,
    User,
    WorkPlanActivity,
    WorkPlanAssignment,
    WorkPlanCategory,
    WorkPlanProject,
    WorkPlanSnapshot,
)
from app.scripts.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Creación automática de tablas y seed inicial si la base está vacía (arranque en Render)
    Base.metadata.create_all(bind=engine)
    if settings.AUTO_SEED:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Export-Filename"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(catalogs.router)
app.include_router(rules.router)
app.include_router(activities.router)
app.include_router(evaluations.router)
app.include_router(exports.router)
app.include_router(work_plan.router)


@app.get("/api/health", tags=["Salud"])
def health_check() -> Dict[str, str]:
    return {"status": "ok", "service": "SIGED API", "version": settings.APP_VERSION}
