from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import create_access_token, sanitize_permissions, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse
from app.schemas.user import UserOption, UserRead

router = APIRouter(prefix="/api/auth", tags=["Autenticación"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    username = payload.username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
        )
    if not user.active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Esta cuenta se encuentra desactivada. Contacte al Administrador.",
        )
    user.permissions = sanitize_permissions(user.permissions, user.profile)
    token = create_access_token(
        subject=user.username,
        extra_claims={"uid": user.id, "profile": user.profile},
    )
    return TokenResponse(access_token=token, user=UserRead.model_validate(user))


@router.get("/me", response_model=UserRead)
def read_me(current_user: User = Depends(get_current_user)) -> UserRead:
    return UserRead.model_validate(current_user)


@router.get("/demo-accounts", response_model=List[UserOption])
def list_demo_accounts(db: Session = Depends(get_db)) -> List[UserOption]:
    """Devuelve metadatos públicos de las cuentas demo administrativas y gestores reales."""
    demo_usernames = ["admin", "subdirectora", "director", "av", "pl"]
    users = db.scalars(
        select(User).where(User.username.in_(demo_usernames), User.active.is_(True))
    ).all()
    order_map = {u: idx for idx, u in enumerate(demo_usernames)}
    ordered = sorted(users, key=lambda u: order_map.get(u.username, 99))
    return [UserOption.model_validate(u) for u in ordered]
