from typing import Dict, List, Type

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_permission
from app.core.database import get_db
from app.models.catalog import (
    MacroActivityCatalog,
    OriginCatalog,
    RoleCatalog,
    TeamCatalog,
)
from app.models.user import User
from app.schemas.rules import (
    CatalogItemCreate,
    CatalogItemRead,
    CatalogItemUpdate,
    CatalogType,
)

router = APIRouter(prefix="/api/catalogs", tags=["Catálogos Maestros"])

CATALOG_MODEL_MAP: Dict[str, Type] = {
    "ROLES": RoleCatalog,
    "TEAMS": TeamCatalog,
    "ORIGINS": OriginCatalog,
    "MACRO_ACTIVITIES": MacroActivityCatalog,
}


def _get_catalog_model(catalog_type: str):
    key = catalog_type.upper()
    model = CATALOG_MODEL_MAP.get(key)
    if model is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Catálogo inválido '{catalog_type}'. Use: ROLES, TEAMS, ORIGINS o MACRO_ACTIVITIES.",
        )
    return model


@router.get("", response_model=Dict[str, List[CatalogItemRead]])
def list_all_catalogs(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> Dict[str, List[CatalogItemRead]]:
    result: Dict[str, List[CatalogItemRead]] = {}
    for key, model in CATALOG_MODEL_MAP.items():
        items = db.scalars(select(model).order_by(model.name.asc())).all()
        result[key] = [CatalogItemRead.model_validate(item) for item in items]
    return result


@router.get("/{catalog_type}", response_model=List[CatalogItemRead])
def list_catalog(
    catalog_type: CatalogType,
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> List[CatalogItemRead]:
    model = _get_catalog_model(catalog_type)
    items = db.scalars(select(model).order_by(model.name.asc())).all()
    return [CatalogItemRead.model_validate(item) for item in items]


@router.post("/{catalog_type}", response_model=CatalogItemRead, status_code=status.HTTP_201_CREATED)
def create_catalog_item(
    catalog_type: CatalogType,
    payload: CatalogItemCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> CatalogItemRead:
    model = _get_catalog_model(catalog_type)
    clean_name = payload.name.strip()
    existing = db.scalar(select(model).where(model.name == clean_name))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"El elemento '{clean_name}' ya existe en {catalog_type}.",
        )
    kwargs = {
        "name": clean_name,
        "description": (payload.description.strip() if payload.description else None),
        "active": payload.active,
    }
    if model is MacroActivityCatalog:
        kwargs["sub_group"] = payload.sub_group.strip() if payload.sub_group else None
    item = model(**kwargs)
    db.add(item)
    db.commit()
    db.refresh(item)
    return CatalogItemRead.model_validate(item)


@router.patch("/{catalog_type}/{item_id}", response_model=CatalogItemRead)
def update_catalog_item(
    catalog_type: CatalogType,
    item_id: int,
    payload: CatalogItemUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> CatalogItemRead:
    model = _get_catalog_model(catalog_type)
    item = db.get(model, item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento no encontrado.")
    if payload.name is not None:
        clean_name = payload.name.strip()
        dup = db.scalar(select(model).where(model.name == clean_name, model.id != item_id))
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Ya existe '{clean_name}' en {catalog_type}.",
            )
        item.name = clean_name
    if payload.sub_group is not None and model is MacroActivityCatalog:
        item.sub_group = payload.sub_group.strip() or None
    if payload.description is not None:
        item.description = payload.description.strip() or None
    if payload.active is not None:
        item.active = payload.active
    db.commit()
    db.refresh(item)
    return CatalogItemRead.model_validate(item)


@router.delete("/{catalog_type}/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_catalog_item(
    catalog_type: CatalogType,
    item_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_permission("manageCatalogs")),
) -> None:
    model = _get_catalog_model(catalog_type)
    item = db.get(model, item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Elemento no encontrado.")
    db.delete(item)
    db.commit()
