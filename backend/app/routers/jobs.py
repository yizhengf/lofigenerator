from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import List, Optional, Union

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Asset, GenerationJob, JobAudioAsset, JobEvent, YouTubeAccount, YouTubePublication
from app.routers.assets import serialize_asset
from app.schemas import (
    DeleteResponse,
    JobActionsRead,
    JobCreateRequest,
    JobDetailRead,
    JobEventRead,
    JobRead,
    JobStateRead,
    RetryResponse,
    YouTubePublicationRead,
    YoutubePublishRequest,
    YoutubePublishResponse,
)
from app.services.job_runner import append_event
from app.services.media import extract_video_frame
from app.services.storage import register_generated_file
from app.services.video_models import get_video_model
from app.config import get_settings


router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])
settings = get_settings()


def _serialize_job_events(events: List[JobEvent]) -> List[JobEventRead]:
    return [
        JobEventRead(
            id=event.id,
            level=event.level,
            stage=event.stage,
            message=event.message,
            created_at=event.created_at,
        )
        for event in events
    ]


def _serialize_youtube_publication(publication: Optional[YouTubePublication]) -> Optional[YouTubePublicationRead]:
    if publication is None:
        return None
    return YouTubePublicationRead(
        id=publication.id,
        youtube_account_id=publication.youtube_account_id,
        youtube_account_title=publication.youtube_account.channel_title if publication.youtube_account else None,
        attempt_count=publication.attempt_count,
        title=publication.title,
        description=publication.description,
        tags=json.loads(publication.tags_json) if publication.tags_json else [],
        privacy_status=publication.privacy_status,
        status=publication.status,
        youtube_video_id=publication.youtube_video_id,
        youtube_video_url=publication.youtube_video_url,
        error_message=publication.error_message,
        published_at=publication.published_at,
        updated_at=publication.updated_at,
    )


def _run_status_label(status: str) -> str:
    return {
        "queued": "排队中",
        "retry_requested": "等待重试",
        "running": "处理中",
        "completed": "已完成",
        "failed": "失败",
    }.get(status, status)


def _stage_label(stage: Optional[str]) -> str:
    return {
        "queued": "等待后台处理",
        "preparing_audio": "整理与拼接音频",
        "preparing_video_source": "整理本地短片",
        "submitting_video_generation": "提交视频生成",
        "waiting_video_generation": "等待模型返回片段",
        "downloading_generated_clip": "下载生成片段",
        "merging_audio_video": "合成长视频",
        "completed": "最终视频已生成",
        "failed": "处理失败",
    }.get(stage or "", stage or "等待处理")


def _publish_status_label(status: str) -> str:
    return {
        "idle": "未发布",
        "queued": "等待发布",
        "uploading": "上传中",
        "processing": "YouTube 处理中",
        "retry_requested": "等待重试",
        "published": "已发布",
        "failed": "发布失败",
    }.get(status, status)


def _get_publish_status(job: GenerationJob) -> str:
    return job.youtube_publication.status if job.youtube_publication else "idle"


def _can_delete_job(job: GenerationJob) -> bool:
    publication_status = _get_publish_status(job)
    if publication_status in {"queued", "uploading", "processing", "retry_requested"}:
        return False
    return job.status in {"completed", "failed"}


def _serialize_job_state(job: GenerationJob) -> JobStateRead:
    publish_status = _get_publish_status(job)
    latest_error = None
    if job.youtube_publication and job.youtube_publication.error_message:
        latest_error = job.youtube_publication.error_message
    elif job.error_message:
        latest_error = job.error_message

    return JobStateRead(
        run_status=job.status,
        run_label=_run_status_label(job.status),
        run_step=_stage_label(job.stage),
        publish_status=publish_status,
        publish_label=_publish_status_label(publish_status),
        latest_error=latest_error,
        has_output=job.final_video_asset is not None,
        is_active=job.status in {"queued", "retry_requested", "running"}
        or publish_status in {"queued", "uploading", "processing", "retry_requested"},
    )


def _serialize_job_actions(job: GenerationJob) -> JobActionsRead:
    publish_status = _get_publish_status(job)
    publish_active = publish_status in {"queued", "uploading", "processing", "retry_requested"}
    publish_locked = publish_status in {"queued", "uploading", "processing", "retry_requested", "published"}
    has_finalize_inputs = job.soundtrack_asset is not None and job.clip_asset is not None

    return JobActionsRead(
        retry_generation=job.status == "failed",
        rerun_finalize=has_finalize_inputs and not publish_locked and job.status in {"completed", "failed"},
        retry_publish=job.final_video_asset is not None and publish_status == "failed",
        publish_to_youtube=job.final_video_asset is not None and not publish_locked,
        delete=_can_delete_job(job),
    )


def serialize_job(job: GenerationJob, include_events: bool = False) -> Union[JobRead, JobDetailRead]:
    audio_assets = [serialize_asset(link.asset) for link in sorted(job.audio_assets, key=lambda item: item.position)]
    payload = {
        "id": job.id,
        "title": job.title,
        "input_mode": job.input_mode,
        "status": job.status,
        "stage": job.stage,
        "provider": job.provider,
        "video_model_key": job.video_model_key,
        "prompt": job.prompt,
        "aspect_ratio": job.aspect_ratio,
        "audio_loop_count": job.audio_loop_count,
        "target_duration_seconds": job.target_duration_seconds,
        "clip_duration_seconds": job.clip_duration_seconds,
        "error_message": job.error_message,
        "youtube_publish_requested": job.youtube_publish_requested,
        "created_at": job.created_at,
        "updated_at": job.updated_at,
        "completed_at": job.completed_at,
        "image_asset": serialize_asset(job.image_asset),
        "source_video_asset": serialize_asset(job.source_video_asset) if job.source_video_asset else None,
        "audio_assets": audio_assets,
        "soundtrack_asset": serialize_asset(job.soundtrack_asset) if job.soundtrack_asset else None,
        "clip_asset": serialize_asset(job.clip_asset) if job.clip_asset else None,
        "final_video_asset": serialize_asset(job.final_video_asset) if job.final_video_asset else None,
        "youtube_publication": _serialize_youtube_publication(job.youtube_publication),
        "state": _serialize_job_state(job),
        "actions": _serialize_job_actions(job),
    }
    if include_events:
        payload["events"] = _serialize_job_events(job.events)
        return JobDetailRead(**payload)
    return JobRead(**payload)


def _asset_is_referenced(db: Session, asset_id: int) -> bool:
    if asset_id is None:
        return False
    if db.query(JobAudioAsset).filter(JobAudioAsset.asset_id == asset_id).first():
        return True
    for column in (
        GenerationJob.image_asset_id,
        GenerationJob.source_video_asset_id,
        GenerationJob.soundtrack_asset_id,
        GenerationJob.clip_asset_id,
        GenerationJob.final_video_asset_id,
    ):
        if db.query(GenerationJob).filter(column == asset_id).first():
            return True
    return False


def _cleanup_asset_if_unused(db: Session, asset: Optional[Asset]) -> None:
    if asset is None or _asset_is_referenced(db, asset.id):
        return

    file_path = Path(asset.file_path)
    db.delete(asset)
    db.commit()

    if file_path.exists():
        try:
            file_path.unlink()
        except OSError:
            pass


@router.get("", response_model=list[JobRead])
def list_jobs(db: Session = Depends(get_db)):
    jobs = db.query(GenerationJob).order_by(GenerationJob.created_at.desc()).all()
    return [serialize_job(job) for job in jobs]


@router.post("", response_model=JobRead)
def create_job(payload: JobCreateRequest, db: Session = Depends(get_db)):
    model = None
    if payload.input_mode == "image_to_video":
        if not payload.video_model_key:
            raise HTTPException(status_code=400, detail="图片模式需要选择视频模型")
        if not payload.prompt or not payload.prompt.strip():
            raise HTTPException(status_code=400, detail="图片模式需要视频提示词")
        if payload.image_asset_id is None:
            raise HTTPException(status_code=400, detail="图片模式需要上传图片")
        try:
            model = get_video_model(payload.video_model_key)
        except KeyError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if payload.aspect_ratio not in model.supported_aspect_ratios:
            raise HTTPException(status_code=400, detail="该模型不支持此画面比例")

    image_asset = None
    if payload.image_asset_id is not None:
        image_asset = db.query(Asset).filter(Asset.id == payload.image_asset_id).first()
        if image_asset is None or image_asset.asset_type != "image":
            raise HTTPException(status_code=400, detail="图片素材不存在")

    source_video_asset = None
    if payload.source_video_asset_id is not None:
        source_video_asset = db.query(Asset).filter(Asset.id == payload.source_video_asset_id).first()
        if source_video_asset is None or source_video_asset.asset_type != "video":
            raise HTTPException(status_code=400, detail="本地短片素材不存在")

    if payload.input_mode == "uploaded_video":
        if source_video_asset is None:
            raise HTTPException(status_code=400, detail="本地短片模式需要先上传视频")
        if image_asset is None:
            preview_dir = settings.generated_dir / "previews"
            preview_dir.mkdir(parents=True, exist_ok=True)
            preview_path = preview_dir / f"source-video-{source_video_asset.id}.png"
            if not preview_path.exists():
                extract_video_frame(Path(source_video_asset.file_path), preview_path)
            image_asset = register_generated_file(
                db,
                preview_path,
                asset_type="image",
                source_type="generated",
                original_name=f"{source_video_asset.original_name}-cover.png",
            )

    audio_assets = (
        db.query(Asset)
        .filter(Asset.id.in_(payload.audio_asset_ids))
        .order_by(Asset.id.asc())
        .all()
    )
    if len(audio_assets) != len(payload.audio_asset_ids):
        raise HTTPException(status_code=400, detail="部分音频素材不存在")
    if any(asset.asset_type != "audio" for asset in audio_assets):
        raise HTTPException(status_code=400, detail="音频素材类型错误")

    ordered_assets = []
    for asset_id in payload.audio_asset_ids:
        asset = next(asset for asset in audio_assets if asset.id == asset_id)
        ordered_assets.append(asset)

    job = GenerationJob(
        title=payload.title.strip(),
        input_mode=payload.input_mode,
        status="queued",
        stage="queued",
        provider=model.provider if model else "local",
        video_model_key=model.key if model else "uploaded_local_video",
        prompt=(payload.prompt or "").strip() or "用户上传本地短片，直接延展成长视频。",
        aspect_ratio=payload.aspect_ratio,
        audio_loop_count=payload.audio_loop_count,
        image_asset_id=image_asset.id,
        source_video_asset_id=source_video_asset.id if source_video_asset else None,
        updated_at=datetime.utcnow(),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    for position, asset in enumerate(ordered_assets):
        db.add(JobAudioAsset(job_id=job.id, asset_id=asset.id, position=position))
    db.commit()
    db.refresh(job)

    append_event(
        db,
        job,
        "queued",
        "任务已创建，等待后台处理。",
        payload={
            "input_mode": payload.input_mode,
            "video_model_key": payload.video_model_key or "uploaded_local_video",
            "audio_loop_count": payload.audio_loop_count,
        },
    )
    db.refresh(job)
    return serialize_job(job)


@router.get("/{job_id}", response_model=JobDetailRead)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    return serialize_job(job, include_events=True)


@router.get("/{job_id}/events", response_model=list[JobEventRead])
def get_job_events(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    return _serialize_job_events(job.events)


@router.post("/{job_id}/retry", response_model=RetryResponse)
def retry_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    if job.status not in {"failed"}:
        raise HTTPException(status_code=409, detail="只有失败的任务可以重新执行")
    job.status = "retry_requested"
    if job.soundtrack_asset_id and job.clip_asset_id:
        job.stage = "merging_audio_video"
    elif job.soundtrack_asset_id:
        job.stage = "preparing_video_source" if job.input_mode == "uploaded_video" else "submitting_video_generation"
    else:
        job.stage = "queued"
    job.error_message = None
    job.completed_at = None
    job.updated_at = datetime.utcnow()
    db.add(job)
    db.commit()
    db.refresh(job)
    append_event(db, job, "queued", "任务已加入恢复队列，系统会从可复用的阶段继续处理。")
    return RetryResponse(job_id=job.id, message="已重新加入处理队列")


@router.post("/{job_id}/rerun-finalize", response_model=RetryResponse)
def rerun_finalize(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    if job.soundtrack_asset is None or job.clip_asset is None:
        raise HTTPException(status_code=409, detail="缺少可复用的音频或短片片段，无法直接重新合成长视频")
    if job.youtube_publication and job.youtube_publication.status in {"queued", "uploading", "processing", "retry_requested", "published"}:
        raise HTTPException(status_code=409, detail="当前任务已进入 YouTube 发布流程，不能重建最终视频")

    previous_final_asset = job.final_video_asset
    job.final_video_asset_id = None
    job.status = "retry_requested"
    job.stage = "merging_audio_video"
    job.error_message = None
    job.completed_at = None
    job.updated_at = datetime.utcnow()
    db.add(job)
    db.commit()
    db.refresh(job)

    _cleanup_asset_if_unused(db, previous_final_asset)
    append_event(db, job, "merging_audio_video", "已请求重新合成长视频，将复用现有音频与短片片段。")
    return RetryResponse(job_id=job.id, message="已加入最终合成队列")


@router.post("/{job_id}/retry-publish", response_model=RetryResponse)
def retry_publish(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    publication = job.youtube_publication
    if publication is None:
        raise HTTPException(status_code=404, detail="这个任务还没有 YouTube 发布记录")
    if job.final_video_asset is None:
        raise HTTPException(status_code=409, detail="任务尚未产出最终视频，无法重试发布")
    if publication.status != "failed":
        raise HTTPException(status_code=409, detail="只有发布失败的任务可以重新排入发布队列")

    publication.status = "queued"
    publication.error_message = None
    publication.youtube_video_id = None
    publication.youtube_video_url = None
    publication.updated_at = datetime.utcnow()
    db.add(publication)
    db.commit()
    db.refresh(publication)
    append_event(
        db,
        job,
        "youtube_queued",
        f"已重新排入 YouTube 发布队列，将再次上传到频道 {publication.youtube_account.channel_title if publication.youtube_account else ''}。",
    )
    return RetryResponse(job_id=job.id, message="已重新加入 YouTube 发布队列")


@router.delete("/{job_id}", response_model=DeleteResponse)
def delete_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")

    if job.status not in {"completed", "failed"}:
        raise HTTPException(status_code=409, detail="进行中的任务不能删除")
    if job.youtube_publication and job.youtube_publication.status in {"queued", "uploading"}:
        raise HTTPException(status_code=409, detail="YouTube 发布中的任务不能删除")

    assets_to_cleanup = [
        job.image_asset if job.image_asset and job.image_asset.source_type == "generated" else None,
        job.source_video_asset,
        job.soundtrack_asset,
        job.clip_asset,
        job.final_video_asset,
        *[link.asset for link in job.audio_assets],
    ]
    generated_dir = settings.generated_dir / f"job_{job.id}"

    db.delete(job)
    db.commit()

    for asset in assets_to_cleanup:
        _cleanup_asset_if_unused(db, asset)

    if generated_dir.exists():
        for file_path in sorted(generated_dir.rglob("*"), reverse=True):
            try:
                if file_path.is_file():
                    file_path.unlink()
                else:
                    file_path.rmdir()
            except OSError:
                pass
        try:
            generated_dir.rmdir()
        except OSError:
            pass

    return DeleteResponse(job_id=job_id, deleted=True, message="任务已删除")


@router.post("/{job_id}/publish/youtube", response_model=YoutubePublishResponse)
def request_youtube_publish(job_id: int, payload: YoutubePublishRequest, db: Session = Depends(get_db)):
    job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
    if job is None:
        raise HTTPException(status_code=404, detail="找不到任务")
    if job.final_video_asset is None:
        raise HTTPException(status_code=400, detail="任务尚未产出可发布的最终视频")
    account = db.query(YouTubeAccount).filter(YouTubeAccount.id == payload.youtube_account_id).first()
    if account is None:
        raise HTTPException(status_code=400, detail="找不到指定的 YouTube 频道")

    publication = job.youtube_publication
    tags = [tag.strip() for tag in payload.tags if tag.strip()]
    if publication is not None and publication.status in {"queued", "uploading", "retry_requested", "processing"}:
        raise HTTPException(status_code=409, detail="这个任务已在 YouTube 发布队列中")
    if publication is not None and publication.status == "published":
        raise HTTPException(status_code=409, detail="这个任务已经发布到 YouTube")
    if publication is None:
        publication = YouTubePublication(
            job_id=job.id,
            youtube_account_id=account.id,
            attempt_count=0,
            title=payload.title.strip(),
            description=payload.description.strip(),
            tags_json=json.dumps(tags, ensure_ascii=False),
            privacy_status=payload.privacy_status,
            status="queued",
        )
        db.add(publication)
    else:
        publication.youtube_account_id = account.id
        publication.title = payload.title.strip()
        publication.description = payload.description.strip()
        publication.tags_json = json.dumps(tags, ensure_ascii=False)
        publication.privacy_status = payload.privacy_status
        publication.status = "queued"
        publication.attempt_count = 0
        publication.error_message = None
        publication.updated_at = datetime.utcnow()
        db.add(publication)

    job.youtube_publish_requested = True
    job.updated_at = datetime.utcnow()
    db.add(job)
    db.commit()
    db.refresh(job)
    append_event(
        db,
        job,
        "youtube_queued",
        f"已排入 YouTube 发布队列，将上传到频道 {account.channel_title}。",
        payload={
            "youtube_account_id": account.id,
            "channel_title": account.channel_title,
            "privacy_status": payload.privacy_status,
            "title": payload.title.strip(),
            "tags": tags,
        },
    )
    return YoutubePublishResponse(
        job_id=job.id,
        message="已排入 YouTube 发布队列。",
        enabled=True,
        publication=_serialize_youtube_publication(job.youtube_publication),
    )
