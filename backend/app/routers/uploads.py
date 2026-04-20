from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.assets import serialize_asset
from app.schemas import UploadAudioResponse, UploadImageResponse, UploadVideoResponse
from app.services.storage import save_upload


router = APIRouter(prefix="/api/v1/uploads", tags=["uploads"])


@router.post("/audio", response_model=UploadAudioResponse)
def upload_audio(files: List[UploadFile] = File(...), db: Session = Depends(get_db)):
    if not files:
        raise HTTPException(status_code=400, detail="請至少上傳一個音訊檔案")
    assets = [save_upload(db, upload_file, "audio") for upload_file in files]
    return UploadAudioResponse(assets=[serialize_asset(asset) for asset in assets])


@router.post("/image", response_model=UploadImageResponse)
def upload_image(file: UploadFile = File(...), db: Session = Depends(get_db)):
    asset = save_upload(db, file, "image")
    return UploadImageResponse(asset=serialize_asset(asset))


@router.post("/video", response_model=UploadVideoResponse)
def upload_video(file: UploadFile = File(...), db: Session = Depends(get_db)):
    asset = save_upload(db, file, "video")
    return UploadVideoResponse(asset=serialize_asset(asset))
