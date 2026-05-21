import json
import logging
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import Asset, GenerationJob, JobAudioAsset, JobEvent, YouTubeAccount, YouTubePublication
from app.services.fal_client import FalApiError, FalClient
from app.services.media import (
    concat_audio_segments,
    download_file,
    file_to_data_uri,
    merge_looped_video_and_audio,
    normalize_image_to_aspect,
    normalize_video_to_aspect,
)
from app.services.storage import register_generated_file
from app.services.video_models import get_video_model
from app.services.youtube import YouTubeApiError, ensure_valid_access_token, fetch_video_status, upload_video


logger = logging.getLogger(__name__)
settings = get_settings()


def _is_retryable_youtube_error(exc: Exception) -> bool:
    message = str(exc).lower()
    retryable_markers = (
        "connection reset",
        "timed out",
        "timeout",
        "remoteprotocolerror",
        "connection failed",
        "server error",
        "temporarily unavailable",
    )
    return any(marker in message for marker in retryable_markers)


def _interpret_youtube_video_state(status_payload: Optional[dict]) -> tuple[str, Optional[str]]:
    if not status_payload:
        return "processing", None

    upload_status = (status_payload.get("upload_status") or "").lower()
    processing_status = (status_payload.get("processing_status") or "").lower()

    if upload_status in {"failed", "rejected", "deleted"}:
        return "failed", f"YouTube 上传状态异常：{upload_status}"
    if processing_status in {"failed", "terminated"}:
        return "failed", f"YouTube 处理失败：{processing_status}"
    if upload_status == "processed" or processing_status == "succeeded":
        return "published", None
    return "processing", None


def append_event(db: Session, job: GenerationJob, stage: str, message: str, level: str = "info", payload: Optional[dict] = None) -> None:
    event = JobEvent(
        job_id=job.id,
        level=level,
        stage=stage,
        message=message,
        payload_json=json.dumps(payload, ensure_ascii=False) if payload else None,
    )
    db.add(event)
    db.commit()


def update_job_stage(db: Session, job: GenerationJob, stage: str, status: Optional[str] = None, error_message: Optional[str] = None) -> None:
    job.stage = stage
    if status:
        job.status = status
    if error_message is not None:
        job.error_message = error_message
    job.updated_at = datetime.utcnow()
    db.add(job)
    db.commit()
    db.refresh(job)


def serialize_job_assets(job: GenerationJob):
    ordered = sorted(job.audio_assets, key=lambda item: item.position)
    return [link.asset for link in ordered]


def _extract_video_url(result: dict) -> Optional[str]:
    if isinstance(result, dict):
        video = result.get("video")
        if isinstance(video, dict) and video.get("url"):
            return str(video["url"])

        videos = result.get("videos")
        if isinstance(videos, list):
            for item in videos:
                if isinstance(item, dict) and item.get("url"):
                    return str(item["url"])

        data = result.get("data")
        if isinstance(data, dict):
            nested = _extract_video_url(data)
            if nested:
                return nested

        for value in result.values():
            if isinstance(value, dict):
                nested = _extract_video_url(value)
                if nested:
                    return nested
            elif isinstance(value, list):
                for item in value:
                    if isinstance(item, dict):
                        nested = _extract_video_url(item)
                        if nested:
                            return nested
    return None


def _asset_file_exists(asset: Optional[Asset]) -> bool:
    if asset is None or not asset.file_path:
        return False
    return Path(asset.file_path).exists()


def process_job(job_id: int) -> None:
    db = SessionLocal()
    try:
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if job is None:
            return

        if job.status not in {"queued", "retry_requested"}:
            return

        job.status = "running"
        job.started_at = job.started_at or datetime.utcnow()
        job.error_message = None
        db.add(job)
        db.commit()
        db.refresh(job)

        audio_links = sorted(job.audio_assets, key=lambda item: item.position)
        audio_assets = [link.asset for link in audio_links]
        image_asset = job.image_asset
        source_video_asset = job.source_video_asset
        model = get_video_model(job.video_model_key) if job.input_mode == "image_to_video" else None

        if not audio_assets:
            raise RuntimeError("任务未绑定任何音频文件。")
        if image_asset is None:
            raise RuntimeError("任务缺少图片素材。")
        if job.input_mode == "uploaded_video" and source_video_asset is None:
            raise RuntimeError("任务缺少本地短片素材。")

        job_dir = settings.work_dir / f"job_{job.id}"
        job_dir.mkdir(parents=True, exist_ok=True)
        output_dir = settings.generated_dir / f"job_{job.id}"
        output_dir.mkdir(parents=True, exist_ok=True)

        soundtrack_asset = job.soundtrack_asset if _asset_file_exists(job.soundtrack_asset) else None
        if soundtrack_asset is None:
            update_job_stage(db, job, "preparing_audio", status="running")
            append_event(db, job, "preparing_audio", "开始整理音频片段与循环次数。")

            soundtrack_path = output_dir / "soundtrack.mp3"
            concat_audio_segments(
                [Path(asset.file_path) for asset in audio_assets],
                loop_count=job.audio_loop_count,
                output_path=soundtrack_path,
            )
            soundtrack_asset = register_generated_file(
                db,
                soundtrack_path,
                asset_type="audio",
                source_type="generated",
                original_name="soundtrack.mp3",
            )
            job.soundtrack_asset_id = soundtrack_asset.id
            job.target_duration_seconds = soundtrack_asset.duration_seconds
            db.add(job)
            db.commit()
            db.refresh(job)
            append_event(
                db,
                job,
                "preparing_audio",
                "音频已完成拼接与循环。",
                payload={
                    "loop_count": job.audio_loop_count,
                    "duration_seconds": soundtrack_asset.duration_seconds,
                },
            )
        else:
            soundtrack_path = Path(soundtrack_asset.file_path)
            if not job.target_duration_seconds and soundtrack_asset.duration_seconds:
                job.target_duration_seconds = soundtrack_asset.duration_seconds
                db.add(job)
                db.commit()
                db.refresh(job)
            append_event(
                db,
                job,
                "preparing_audio",
                "检测到已存在的拼接音频，本次恢复将直接复用。",
                payload={"duration_seconds": soundtrack_asset.duration_seconds},
            )

        clip_path = None
        if job.input_mode == "uploaded_video":
            clip_asset = job.clip_asset if _asset_file_exists(job.clip_asset) else None
            if clip_asset is None:
                update_job_stage(db, job, "preparing_video_source", status="running")
                append_event(
                    db,
                    job,
                    "preparing_video_source",
                    "用户上传的本地短片已进入整理流程，准备进行比例校正与 loop。",
                )
                clip_path = output_dir / "uploaded-source-clip.mp4"
                normalize_video_to_aspect(Path(source_video_asset.file_path), job.aspect_ratio, clip_path)
                clip_asset = register_generated_file(
                    db,
                    clip_path,
                    asset_type="video",
                    source_type="generated",
                    original_name="uploaded-source-clip.mp4",
                )
                job.clip_asset_id = clip_asset.id
                job.clip_duration_seconds = clip_asset.duration_seconds
                db.add(job)
                db.commit()
                db.refresh(job)
            else:
                clip_path = Path(clip_asset.file_path)
                if not job.clip_duration_seconds and clip_asset.duration_seconds:
                    job.clip_duration_seconds = clip_asset.duration_seconds
                    db.add(job)
                    db.commit()
                    db.refresh(job)
                append_event(db, job, "preparing_video_source", "检测到已整理好的本地短片，本次恢复将直接复用。")
        else:
            clip_asset = job.clip_asset if _asset_file_exists(job.clip_asset) else None
            if clip_asset is None:
                prepared_image_path = job_dir / "prepared-image.png"
                normalize_image_to_aspect(Path(image_asset.file_path), job.aspect_ratio, prepared_image_path)
                image_data_uri = file_to_data_uri(prepared_image_path, "image/png")

                fal = FalClient()
                update_job_stage(db, job, "submitting_video_generation", status="running")
                append_event(
                    db,
                    job,
                    "submitting_video_generation",
                    f"提交 fal.ai 视频生成请求：{model.label}",
                    payload={"endpoint_id": model.endpoint_id},
                )
                submit_result = fal.submit(
                    model.endpoint_id,
                    model.build_payload(
                        image_data_uri=image_data_uri,
                        prompt=job.prompt,
                        aspect_ratio=job.aspect_ratio,
                    ),
                )

                job.provider = model.provider
                job.provider_request_id = submit_result.get("request_id") or submit_result.get("requestId")
                job.provider_status_url = submit_result.get("status_url")
                job.provider_response_url = submit_result.get("response_url")
                db.add(job)
                db.commit()
                db.refresh(job)

                if not job.provider_status_url:
                    raise RuntimeError("fal.ai 未返回 status_url，无法跟踪任务。")

                update_job_stage(db, job, "waiting_video_generation", status="running")
                append_event(db, job, "waiting_video_generation", "等待 fal.ai 产出短视频片段。")

                started_polling = time.time()
                last_status = ""
                result_payload = None
                while True:
                    status_payload = fal.get_status(job.provider_status_url)
                    current_status = status_payload.get("status", "").upper()

                    if current_status != last_status and current_status:
                        append_event(
                            db,
                            job,
                            "waiting_video_generation",
                            f"fal.ai 状态更新：{current_status}",
                        )
                        last_status = current_status

                    if current_status == "COMPLETED":
                        response_url = job.provider_response_url or status_payload.get("response_url")
                        if not response_url:
                            raise RuntimeError("fal.ai 任务完成，但没有 response_url。")
                        result_payload = fal.get_result(response_url)
                        break

                    if current_status in {"FAILED", "ERROR", "CANCELLED"}:
                        raise RuntimeError(f"fal.ai 任务失败：{status_payload}")

                    if time.time() - started_polling > settings.max_fal_wait_seconds:
                        raise RuntimeError("等待 fal.ai 任务超时。")

                    time.sleep(settings.fal_poll_interval_seconds)

                video_url = _extract_video_url(result_payload)
                if not video_url:
                    raise RuntimeError(f"找不到生成视频网址：{result_payload}")

                update_job_stage(db, job, "downloading_generated_clip", status="running")
                append_event(db, job, "downloading_generated_clip", "下载 fal.ai 产出的短视频。")

                clip_path = output_dir / "generated-clip.mp4"
                download_file(video_url, clip_path)
                clip_asset = register_generated_file(
                    db,
                    clip_path,
                    asset_type="video",
                    source_type="generated",
                    original_name="generated-clip.mp4",
                )
                job.clip_asset_id = clip_asset.id
                job.clip_duration_seconds = clip_asset.duration_seconds
                db.add(job)
                db.commit()
                db.refresh(job)
            else:
                clip_path = Path(clip_asset.file_path)
                if not job.clip_duration_seconds and clip_asset.duration_seconds:
                    job.clip_duration_seconds = clip_asset.duration_seconds
                    db.add(job)
                    db.commit()
                    db.refresh(job)
                append_event(db, job, "downloading_generated_clip", "检测到已生成的视频片段，本次恢复将直接复用。")

        if clip_path is None:
            raise RuntimeError("缺少可供延展的短视频來源。")

        update_job_stage(db, job, "merging_audio_video", status="running")
        append_event(
            db,
            job,
            "merging_audio_video",
            "将短视频循环到音频长度并输出最终视频。",
        )

        final_video_path = output_dir / "final-video.mp4"
        merge_looped_video_and_audio(clip_path, soundtrack_path, final_video_path)
        final_video_asset = register_generated_file(
            db,
            final_video_path,
            asset_type="video",
            source_type="generated",
            original_name="final-video.mp4",
        )
        job.final_video_asset_id = final_video_asset.id
        job.status = "completed"
        job.stage = "completed"
        job.completed_at = datetime.utcnow()
        job.updated_at = datetime.utcnow()
        db.add(job)
        db.commit()
        db.refresh(job)
        append_event(db, job, "completed", "任务完成，最终视频已可下载。")
    except Exception as exc:  # noqa: BLE001
        logger.exception("Job %s failed", job_id)
        job = db.query(GenerationJob).filter(GenerationJob.id == job_id).first()
        if job is not None:
            update_job_stage(db, job, job.stage or "failed", status="failed", error_message=str(exc))
            append_event(db, job, "failed", f"任务失败：{exc}", level="error")
    finally:
        db.close()


def process_youtube_publication(publication_id: int) -> None:
    db = SessionLocal()
    try:
        publication = db.query(YouTubePublication).filter(YouTubePublication.id == publication_id).first()
        if publication is None:
            return
        if publication.status not in {"queued", "retry_requested", "processing"}:
            return

        job = db.query(GenerationJob).filter(GenerationJob.id == publication.job_id).first()
        account = None
        if publication.youtube_account_id:
            account = db.query(YouTubeAccount).filter(YouTubeAccount.id == publication.youtube_account_id).first()
        if account is None:
            account = db.query(YouTubeAccount).first()
        if job is None:
            raise RuntimeError("找不到对应的视频任务。")
        if account is None:
            raise RuntimeError("尚未绑定 YouTube 频道。")
        if publication.status != "processing" and job.final_video_asset is None:
            raise RuntimeError("任务尚未产出最终视频，无法发布。")

        if publication.status == "processing":
            access_token = ensure_valid_access_token(db, account)
            status_payload = fetch_video_status(access_token, publication.youtube_video_id or "")
            resolved_status, status_error = _interpret_youtube_video_state(status_payload)

            publication.updated_at = datetime.utcnow()
            if resolved_status == "published":
                publication.status = "published"
                publication.error_message = None
                publication.published_at = publication.published_at or datetime.utcnow()
                db.add(publication)
                db.commit()
                db.refresh(publication)
                append_event(
                    db,
                    job,
                    "youtube_published",
                    "YouTube 处理完成，视频已可访问。",
                    payload={"video_id": publication.youtube_video_id, "video_url": publication.youtube_video_url, "status": status_payload},
                )
                return

            if resolved_status == "failed":
                publication.status = "failed"
                publication.error_message = status_error or "YouTube 处理失败。"
                db.add(publication)
                db.commit()
                db.refresh(publication)
                append_event(
                    db,
                    job,
                    "youtube_failed",
                    f"YouTube 处理失败：{publication.error_message}",
                    level="error",
                )
                return

            db.add(publication)
            db.commit()
            return

        publication.status = "uploading"
        publication.attempt_count = (publication.attempt_count or 0) + 1
        publication.error_message = None
        publication.updated_at = datetime.utcnow()
        db.add(publication)
        db.commit()
        db.refresh(publication)
        append_event(
            db,
            job,
            "youtube_uploading",
            f"开始上传视频到 YouTube 频道 {account.channel_title}。",
            payload={
                "privacy_status": publication.privacy_status,
                "title": publication.title,
                "attempt_count": publication.attempt_count,
            },
        )

        result = upload_video(
            db,
            account,
            publication,
            Path(job.final_video_asset.file_path),
            mime_type=job.final_video_asset.mime_type or "video/mp4",
        )

        publication.status = "published"
        publication.youtube_video_id = result["video_id"]
        publication.youtube_video_url = result["video_url"]
        publication.updated_at = datetime.utcnow()
        resolved_status, status_error = _interpret_youtube_video_state(result.get("status"))

        if resolved_status == "published":
            publication.status = "published"
            publication.published_at = datetime.utcnow()
            publication.error_message = None
            db.add(publication)
            db.commit()
            db.refresh(publication)
            append_event(
                db,
                job,
                "youtube_published",
                "YouTube 发布完成。",
                payload={
                    "video_id": publication.youtube_video_id,
                    "video_url": publication.youtube_video_url,
                    "status": result.get("status"),
                },
            )
            return

        if resolved_status == "failed":
            raise YouTubeApiError(status_error or "YouTube 处理失败。")

        publication.status = "processing"
        publication.error_message = None
        db.add(publication)
        db.commit()
        db.refresh(publication)
        append_event(
            db,
            job,
            "youtube_processing",
            "视频已上传到 YouTube，正在等待 YouTube 完成处理。",
            payload={
                "video_id": publication.youtube_video_id,
                "video_url": publication.youtube_video_url,
                "status": result.get("status"),
            },
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("YouTube publication %s failed", publication_id)
        publication = db.query(YouTubePublication).filter(YouTubePublication.id == publication_id).first()
        if publication is not None:
            job = db.query(GenerationJob).filter(GenerationJob.id == publication.job_id).first()
            should_retry = (
                publication.attempt_count < settings.youtube_publish_retry_limit
                and _is_retryable_youtube_error(exc)
            )

            publication.status = "retry_requested" if should_retry else "failed"
            publication.error_message = str(exc)
            publication.updated_at = datetime.utcnow()
            db.add(publication)
            db.commit()

            if job is not None:
                if should_retry:
                    append_event(
                        db,
                        job,
                        "youtube_retry_requested",
                        f"YouTube 上传中断，系统将自动重试（第 {publication.attempt_count}/{settings.youtube_publish_retry_limit} 次尝试后重排）。",
                        level="warning",
                    )
                else:
                    append_event(db, job, "youtube_failed", f"YouTube 发布失败：{exc}", level="error")
    finally:
        db.close()


class JobWorker:
    def __init__(self) -> None:
        self._thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="job-worker", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=3)

    def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            db = SessionLocal()
            try:
                next_job = (
                    db.query(GenerationJob)
                    .filter(GenerationJob.status.in_(["queued", "retry_requested"]))
                    .order_by(GenerationJob.created_at.asc())
                    .first()
                )
                if next_job:
                    job_id = next_job.id
                    db.close()
                    process_job(job_id)
                    continue

                next_publication = (
                    db.query(YouTubePublication)
                    .filter(YouTubePublication.status.in_(["queued", "retry_requested"]))
                    .order_by(YouTubePublication.created_at.asc())
                    .first()
                )
                if next_publication:
                    publication_id = next_publication.id
                    db.close()
                    process_youtube_publication(publication_id)
                    continue

                processing_publication = (
                    db.query(YouTubePublication)
                    .filter(
                        YouTubePublication.status == "processing",
                        YouTubePublication.updated_at
                        <= datetime.utcnow() - timedelta(seconds=settings.youtube_processing_poll_interval_seconds),
                    )
                    .order_by(YouTubePublication.updated_at.asc())
                    .first()
                )
                if processing_publication:
                    publication_id = processing_publication.id
                    db.close()
                    process_youtube_publication(publication_id)
                    continue
            except FalApiError as exc:
                logger.exception("fal.ai error in worker loop: %s", exc)
            except YouTubeApiError as exc:
                logger.exception("YouTube error in worker loop: %s", exc)
            except Exception:  # noqa: BLE001
                logger.exception("Unexpected worker error")
            finally:
                try:
                    db.close()
                except Exception:  # noqa: BLE001
                    pass

            time.sleep(settings.worker_poll_interval_seconds)


def recover_interrupted_jobs() -> None:
    db = SessionLocal()
    try:
        running_jobs = db.query(GenerationJob).filter(GenerationJob.status == "running").all()
        for job in running_jobs:
            job.status = "retry_requested"
            job.updated_at = datetime.utcnow()
            db.add(job)
        uploading_publications = db.query(YouTubePublication).filter(YouTubePublication.status == "uploading").all()
        for publication in uploading_publications:
            publication.status = "retry_requested"
            publication.updated_at = datetime.utcnow()
            db.add(publication)
        db.commit()
    finally:
        db.close()
