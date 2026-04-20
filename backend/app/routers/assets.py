from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Asset
from app.schemas import AssetRead
from app.services.storage import asset_url


router = APIRouter(prefix="/api/v1/assets", tags=["assets"])


def serialize_asset(asset: Asset) -> AssetRead:
    return AssetRead(
        id=asset.id,
        asset_type=asset.asset_type,
        source_type=asset.source_type,
        original_name=asset.original_name,
        mime_type=asset.mime_type,
        file_size=asset.file_size,
        duration_seconds=asset.duration_seconds,
        width=asset.width,
        height=asset.height,
        url=asset_url(asset.relative_url),
        download_url=asset_url(f"/api/v1/assets/{asset.id}/download"),
        created_at=asset.created_at,
    )


@router.get("", response_model=List[AssetRead])
def list_assets(asset_type: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    query = db.query(Asset)
    if asset_type:
        query = query.filter(Asset.asset_type == asset_type)
    assets = query.order_by(Asset.created_at.desc()).all()
    return [serialize_asset(asset) for asset in assets]


@router.get("/{asset_id}", response_model=AssetRead)
def get_asset(asset_id: int, db: Session = Depends(get_db)):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if asset is None:
        raise HTTPException(status_code=404, detail="找不到檔案")
    return serialize_asset(asset)


@router.get("/{asset_id}/download")
def download_asset(asset_id: int, db: Session = Depends(get_db)):
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if asset is None:
        raise HTTPException(status_code=404, detail="找不到檔案")
    return FileResponse(
        asset.file_path,
        filename=asset.original_name,
        media_type=asset.mime_type,
    )
