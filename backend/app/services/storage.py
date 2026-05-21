import hashlib
import mimetypes
import shutil
import uuid
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Asset
from app.services.media import get_media_metadata


settings = get_settings()


def ensure_storage_dirs() -> None:
    for path in (
        settings.storage_dir,
        settings.uploads_dir / "images",
        settings.uploads_dir / "audio",
        settings.uploads_dir / "videos",
        settings.generated_dir,
        settings.work_dir,
    ):
        path.mkdir(parents=True, exist_ok=True)


def _guess_mime_type(file_name: str, fallback: Optional[str]) -> str:
    guessed = mimetypes.guess_type(file_name)[0]
    return fallback or guessed or "application/octet-stream"


def _checksum(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as file_obj:
        for chunk in iter(lambda: file_obj.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _relative_url(file_path: Path) -> str:
    if file_path.is_relative_to(settings.storage_dir):
        return "/media/" + str(file_path.relative_to(settings.storage_dir)).replace("\\", "/")
    raise ValueError("文件不在 storage 目錄内")


def save_upload(db: Session, upload_file: UploadFile, asset_type: str) -> Asset:
    if asset_type not in {"image", "audio", "video"}:
        raise HTTPException(status_code=400, detail="不支援的文件类型")

    default_extension = {
        "image": ".png",
        "audio": ".mp3",
        "video": ".mp4",
    }[asset_type]
    extension = Path(upload_file.filename or "").suffix or default_extension
    stored_name = f"{uuid.uuid4().hex}{extension.lower()}"
    target_dir = settings.uploads_dir / {
        "image": "images",
        "audio": "audio",
        "video": "videos",
    }[asset_type]
    target_path = target_dir / stored_name

    with target_path.open("wb") as buffer:
        shutil.copyfileobj(upload_file.file, buffer)

    duration, width, height = get_media_metadata(target_path)

    asset = Asset(
        asset_type=asset_type,
        source_type="upload",
        original_name=upload_file.filename or stored_name,
        stored_name=stored_name,
        mime_type=_guess_mime_type(upload_file.filename or stored_name, upload_file.content_type),
        file_path=str(target_path),
        relative_url=_relative_url(target_path),
        file_size=target_path.stat().st_size,
        checksum=_checksum(target_path),
        duration_seconds=duration,
        width=width,
        height=height,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def register_generated_file(
    db: Session,
    file_path: Path,
    asset_type: str,
    source_type: str = "generated",
    original_name: Optional[str] = None,
    mime_type: Optional[str] = None,
) -> Asset:
    duration, width, height = get_media_metadata(file_path)
    asset = Asset(
        asset_type=asset_type,
        source_type=source_type,
        original_name=original_name or file_path.name,
        stored_name=file_path.name,
        mime_type=mime_type or mimetypes.guess_type(file_path.name)[0] or "application/octet-stream",
        file_path=str(file_path),
        relative_url=_relative_url(file_path),
        file_size=file_path.stat().st_size,
        checksum=_checksum(file_path),
        duration_seconds=duration,
        width=width,
        height=height,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def asset_url(relative_url: str) -> str:
    if settings.public_api_base_url:
        return f"{settings.public_api_base_url.rstrip('/')}{relative_url}"
    return relative_url
