from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.utcnow()


class Asset(Base):
    __tablename__ = "assets"

    id = Column(Integer, primary_key=True, index=True)
    asset_type = Column(String(32), nullable=False, index=True)
    source_type = Column(String(32), nullable=False, default="upload")
    original_name = Column(String(255), nullable=False)
    stored_name = Column(String(255), nullable=False)
    mime_type = Column(String(255), nullable=False)
    file_path = Column(Text, nullable=False)
    relative_url = Column(Text, nullable=False)
    file_size = Column(Integer, nullable=False, default=0)
    checksum = Column(String(64), nullable=True)
    duration_seconds = Column(Float, nullable=True)
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)
    metadata_json = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)


class AppSetting(Base):
    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True, index=True)
    setting_key = Column(String(128), nullable=False, unique=True, index=True)
    setting_value = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)


class JobAudioAsset(Base):
    __tablename__ = "job_audio_assets"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("generation_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    asset_id = Column(Integer, ForeignKey("assets.id", ondelete="CASCADE"), nullable=False, index=True)
    position = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=utcnow)

    asset = relationship("Asset")


class GenerationJob(Base):
    __tablename__ = "generation_jobs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    input_mode = Column(String(32), nullable=False, default="image_to_video")
    status = Column(String(32), nullable=False, default="queued", index=True)
    stage = Column(String(64), nullable=False, default="queued")
    provider = Column(String(32), nullable=False, default="fal")
    video_model_key = Column(String(64), nullable=False)
    prompt = Column(Text, nullable=False)
    aspect_ratio = Column(String(16), nullable=False, default="16:9")
    audio_loop_count = Column(Integer, nullable=False, default=1)
    target_duration_seconds = Column(Float, nullable=True)
    clip_duration_seconds = Column(Float, nullable=True)
    image_asset_id = Column(Integer, ForeignKey("assets.id"), nullable=False)
    source_video_asset_id = Column(Integer, ForeignKey("assets.id"), nullable=True)
    soundtrack_asset_id = Column(Integer, ForeignKey("assets.id"), nullable=True)
    clip_asset_id = Column(Integer, ForeignKey("assets.id"), nullable=True)
    final_video_asset_id = Column(Integer, ForeignKey("assets.id"), nullable=True)
    provider_request_id = Column(String(255), nullable=True)
    provider_status_url = Column(Text, nullable=True)
    provider_response_url = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    youtube_publish_requested = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    image_asset = relationship("Asset", foreign_keys=[image_asset_id])
    source_video_asset = relationship("Asset", foreign_keys=[source_video_asset_id])
    soundtrack_asset = relationship("Asset", foreign_keys=[soundtrack_asset_id])
    clip_asset = relationship("Asset", foreign_keys=[clip_asset_id])
    final_video_asset = relationship("Asset", foreign_keys=[final_video_asset_id])
    audio_assets = relationship(
        "JobAudioAsset",
        order_by="JobAudioAsset.position",
        cascade="all, delete-orphan",
    )
    events = relationship(
        "JobEvent",
        order_by="JobEvent.created_at",
        cascade="all, delete-orphan",
    )
    youtube_publication = relationship(
        "YouTubePublication",
        uselist=False,
        back_populates="job",
        cascade="all, delete-orphan",
    )


class JobEvent(Base):
    __tablename__ = "job_events"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("generation_jobs.id", ondelete="CASCADE"), nullable=False, index=True)
    level = Column(String(16), nullable=False, default="info")
    stage = Column(String(64), nullable=False)
    message = Column(Text, nullable=False)
    payload_json = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)


class YouTubeAccount(Base):
    __tablename__ = "youtube_accounts"

    id = Column(Integer, primary_key=True, index=True)
    channel_id = Column(String(255), nullable=False, unique=True, index=True)
    channel_title = Column(String(255), nullable=False)
    channel_handle = Column(String(255), nullable=True)
    thumbnail_url = Column(Text, nullable=True)
    google_account_email = Column(String(255), nullable=True, index=True)
    google_account_name = Column(String(255), nullable=True)
    google_account_picture = Column(Text, nullable=True)
    access_token = Column(Text, nullable=False)
    refresh_token = Column(Text, nullable=False)
    token_expiry = Column(DateTime, nullable=True)
    scope = Column(Text, nullable=True)
    connected_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)


class YouTubePublication(Base):
    __tablename__ = "youtube_publications"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("generation_jobs.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    youtube_account_id = Column(Integer, ForeignKey("youtube_accounts.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    tags_json = Column(Text, nullable=True)
    privacy_status = Column(String(32), nullable=False, default="private")
    status = Column(String(32), nullable=False, default="idle", index=True)
    attempt_count = Column(Integer, nullable=False, default=0)
    youtube_video_id = Column(String(255), nullable=True)
    youtube_video_url = Column(Text, nullable=True)
    error_message = Column(Text, nullable=True)
    published_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=utcnow)
    updated_at = Column(DateTime, nullable=False, default=utcnow, onupdate=utcnow)

    job = relationship("GenerationJob", back_populates="youtube_publication")
    youtube_account = relationship("YouTubeAccount")
