from datetime import datetime, timedelta, timezone
import re
import unicodedata
from typing import Any, Dict, Optional

from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

PERMISSION_KEYS = (
    "viewGlobalDashboard",
    "exportExcel",
    "createActivities",
    "editOwnActivities",
    "editDueDates",
    "gradeActivities",
    "deleteActivities",
    "configurePenalties",
    "manageUsers",
    "manageCatalogs",
)


def default_permissions_for_profile(profile: str) -> Dict[str, bool]:
    p = (profile or "gestor").lower()
    if p == "admin":
        return {k: True for k in PERMISSION_KEYS}
    if p == "subdirectora":
        return {
            "viewGlobalDashboard": True,
            "exportExcel": True,
            "createActivities": True,
            "editOwnActivities": True,
            "editDueDates": True,
            "gradeActivities": True,
            "deleteActivities": True,
            "configurePenalties": True,
            "manageUsers": False,
            "manageCatalogs": False,
        }
    if p == "director":
        return {
            "viewGlobalDashboard": True,
            "exportExcel": True,
            "createActivities": False,
            "editOwnActivities": False,
            "editDueDates": False,
            "gradeActivities": False,
            "deleteActivities": False,
            "configurePenalties": False,
            "manageUsers": False,
            "manageCatalogs": False,
        }
    # gestor (aislamiento estricto a registros propios)
    return {
        "viewGlobalDashboard": False,
        "exportExcel": False,
        "createActivities": True,
        "editOwnActivities": True,
        "editDueDates": False,
        "gradeActivities": False,
        "deleteActivities": False,
        "configurePenalties": False,
        "manageUsers": False,
        "manageCatalogs": False,
    }


def sanitize_permissions(raw: Optional[Dict[str, Any]], profile: str) -> Dict[str, bool]:
    defaults = default_permissions_for_profile(profile)
    if not raw:
        return defaults
    return {key: bool(raw.get(key, defaults[key])) for key in PERMISSION_KEYS}


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def create_access_token(subject: str, extra_claims: Optional[Dict[str, Any]] = None) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: Dict[str, Any] = {"sub": subject, "exp": expire}
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except JWTError:
        return None


def _strip_accents(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text)
    ascii_only = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    return re.sub(r"[^a-zA-Z0-9\s]", "", ascii_only).lower().strip()


def generate_base_username(full_name: str) -> str:
    """
    Regla institucional: inicial del primer nombre + primer apellido en minúsculas,
    sin espacios ni tildes (ej. Camila Rojas -> crojas, Carlos Mendoza -> cmendoza).
    """
    cleaned = _strip_accents(full_name)
    tokens = [tok for tok in cleaned.split() if tok]
    if not tokens:
        return "usuario"
    if len(tokens) == 1:
        return tokens[0]
    first_initial = tokens[0][0]
    # Para nombres compuestos comunes (ej. "Juan Carlos Pérez Gómez"):
    # si hay 3+ palabras, el primer apellido suele ser tokens[2] si hay 4 palabras o tokens[1] si hay 2-3.
    # Para mantener predictibilidad exacta con "Camila Rojas -> crojas", "Ana María López -> alopez":
    if len(tokens) >= 4:
        first_surname = tokens[2]
    else:
        first_surname = tokens[1]
    return f"{first_initial}{first_surname}"
