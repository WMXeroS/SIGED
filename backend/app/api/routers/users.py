from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, has_permission, require_permission
from app.core.database import get_db
from app.core.security import (
    generate_base_username,
    get_password_hash,
    sanitize_permissions,
)
from app.models.user import User
from app.schemas.user import (
    UserCreate,
    UserOption,
    UserRead,
    UserUpdate,
    UsernamePreviewResponse,
)
from app.services.metrics_engine import recalculate_activities

router = APIRouter(prefix="/api/users", tags=["Usuarios"])


def _ensure_unique_username(
    db: Session, base_username: str, exclude_user_id: Optional[int] = None
) -> str:
    clean = "".join(ch for ch in base_username.lower().strip() if ch.isalnum() or ch in "._-")
    if not clean:
        clean = "usuario"
    candidate = clean
    suffix = 2
    while True:
        stmt = select(User).where(User.username == candidate)
        if exclude_user_id is not None:
            stmt = stmt.where(User.id != exclude_user_id)
        existing = db.scalar(stmt)
        if existing is None:
            return candidate
        candidate = f"{clean}{suffix}"
        suffix += 1


@router.get("/options", response_model=List[UserOption])
def list_user_options(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[UserOption]:
    """Opciones de gestores reales para filtros y asignación (excluye cuentas staff_only). Respeta aislamiento estricto de Gestor."""
    if not has_permission(current_user, "viewGlobalDashboard"):
        return [UserOption.model_validate(current_user)]
    users = db.scalars(
        select(User)
        .where(User.is_staff_only.is_(False))
        .order_by(User.full_name.asc())
    ).all()
    return [UserOption.model_validate(u) for u in users]


@router.get("/suggest-username", response_model=UsernamePreviewResponse)
def suggest_username(
    full_name: str = Query(..., min_length=1),
    exclude_user_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageUsers")),
) -> UsernamePreviewResponse:
    base = generate_base_username(full_name)
    unique = _ensure_unique_username(db, base, exclude_user_id=exclude_user_id)
    return UsernamePreviewResponse(suggested_username=unique)


@router.get("", response_model=List[UserRead])
def list_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageUsers")),
) -> List[UserRead]:
    users = db.scalars(select(User).order_by(User.id.asc())).all()
    for u in users:
        u.permissions = sanitize_permissions(u.permissions, u.profile)
    return [UserRead.model_validate(u) for u in users]


@router.post("", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageUsers")),
) -> UserRead:
    requested = (payload.username or "").strip().lower()
    if requested:
        existing = db.scalar(select(User).where(User.username == requested))
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"El nombre de usuario '{requested}' ya existe.",
            )
        final_username = requested
    else:
        base = generate_base_username(payload.full_name)
        final_username = _ensure_unique_username(db, base)

    perms = sanitize_permissions(payload.permissions, payload.profile)
    user = User(
        full_name=payload.full_name.strip(),
        username=final_username,
        password_hash=get_password_hash(payload.password),
        profile=payload.profile,
        role_name=payload.role_name.strip(),
        team_name=payload.team_name.strip(),
        weekly_goal_hours=payload.weekly_goal_hours,
        active=payload.active,
        permissions=perms,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)


@router.patch("/{user_id}", response_model=UserRead)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("manageUsers")),
) -> UserRead:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.")

    goal_changed = False

    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()

    if payload.username is not None:
        new_username = payload.username.strip().lower()
        if new_username != user.username:
            exists = db.scalar(
                select(User).where(User.username == new_username, User.id != user.id)
            )
            if exists is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"El nombre de usuario '{new_username}' ya está en uso.",
                )
            user.username = new_username

    if payload.password:
        user.password_hash = get_password_hash(payload.password)

    if payload.profile is not None:
        user.profile = payload.profile

    if payload.role_name is not None:
        user.role_name = payload.role_name.strip()

    if payload.team_name is not None:
        user.team_name = payload.team_name.strip()

    if payload.weekly_goal_hours is not None and payload.weekly_goal_hours != user.weekly_goal_hours:
        user.weekly_goal_hours = payload.weekly_goal_hours
        goal_changed = True

    if payload.active is not None:
        if user.id == current_user.id and not payload.active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No puede desactivar su propia cuenta activa.",
            )
        user.active = payload.active

    if payload.permissions is not None:
        user.permissions = sanitize_permissions(payload.permissions, user.profile)
    else:
        user.permissions = sanitize_permissions(user.permissions, user.profile)

    db.flush()
    if goal_changed:
        recalculate_activities(db, user_ids=[user.id])

    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission("manageUsers")),
) -> None:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.")
    if user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puede eliminar su propia cuenta.",
        )
    db.delete(user)
    db.commit()
