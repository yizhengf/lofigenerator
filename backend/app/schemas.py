from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field, validator


class AssetRead(BaseModel):
    id: int
    asset_type: str
    source_type: str
    original_name: str
    mime_type: str
    file_size: int
    duration_seconds: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None
    url: str
    download_url: str
    created_at: datetime


class UploadAudioResponse(BaseModel):
    assets: List[AssetRead]


class UploadImageResponse(BaseModel):
    asset: AssetRead


class UploadVideoResponse(BaseModel):
    asset: AssetRead


class VideoModelRead(BaseModel):
    key: str
    label: str
    provider: str
    description: str
    endpoint_id: str
    estimated_clip_seconds: float
    supported_aspect_ratios: List[str]
    estimated_cost_usd: float
    pricing_label: str


class ProviderCredentialStatusRead(BaseModel):
    configured: bool = False
    masked_value: Optional[str] = None
    source: str = "missing"


class IntegrationSettingsRead(BaseModel):
    fal: ProviderCredentialStatusRead


class FalKeyUpdateRequest(BaseModel):
    api_key: str = Field(default="", max_length=512)


class FalKeyUpdateResponse(BaseModel):
    configured: bool = False
    masked_value: Optional[str] = None
    source: str = "missing"
    message: str


class YouTubeAccountRead(BaseModel):
    id: int
    channel_id: str
    channel_title: str
    channel_handle: Optional[str] = None
    thumbnail_url: Optional[str] = None
    google_account_email: Optional[str] = None
    google_account_name: Optional[str] = None
    google_account_picture: Optional[str] = None
    connected_at: datetime
    scopes: List[str] = []


class YouTubeAccountsRead(BaseModel):
    oauth_configured: bool = False
    accounts: List[YouTubeAccountRead] = []


class YouTubePublicationRead(BaseModel):
    id: int
    youtube_account_id: Optional[int] = None
    youtube_account_title: Optional[str] = None
    attempt_count: int = 0
    title: str
    description: Optional[str] = None
    tags: List[str] = []
    privacy_status: str
    status: str
    youtube_video_id: Optional[str] = None
    youtube_video_url: Optional[str] = None
    error_message: Optional[str] = None
    published_at: Optional[datetime] = None
    updated_at: datetime


class JobStateRead(BaseModel):
    run_status: str
    run_label: str
    run_step: str
    publish_status: str
    publish_label: str
    latest_error: Optional[str] = None
    has_output: bool = False
    is_active: bool = False


class JobActionsRead(BaseModel):
    retry_generation: bool = False
    rerun_finalize: bool = False
    retry_publish: bool = False
    publish_to_youtube: bool = False
    delete: bool = False


class YouTubeConnectStartResponse(BaseModel):
    auth_url: str


class YouTubeDisconnectResponse(BaseModel):
    disconnected: bool


class YoutubePublishRequest(BaseModel):
    youtube_account_id: int = Field(..., ge=1)
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(default="", max_length=5000)
    tags: List[str] = Field(default_factory=list, max_items=20)
    privacy_status: str = Field(default="private")

    @validator("privacy_status")
    def validate_privacy_status(cls, value: str):
        allowed = {"private", "public", "unlisted"}
        if value not in allowed:
            raise ValueError("不支持的 YouTube 隐私设置")
        return value


class JobCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    input_mode: str = Field(default="image_to_video")
    prompt: Optional[str] = None
    image_asset_id: Optional[int] = None
    source_video_asset_id: Optional[int] = None
    audio_asset_ids: List[int] = Field(..., min_items=1)
    audio_loop_count: int = Field(default=1, ge=1, le=100)
    video_model_key: Optional[str] = None
    aspect_ratio: str = Field(default="16:9")

    @validator("input_mode")
    def validate_input_mode(cls, value: str):
        allowed = {"image_to_video", "uploaded_video"}
        if value not in allowed:
            raise ValueError("不支持的素材来源模式")
        return value

    @validator("aspect_ratio")
    def validate_aspect_ratio(cls, value: str):
        allowed = {"16:9", "9:16", "1:1"}
        if value not in allowed:
            raise ValueError("不支持的画面比例")
        return value


class JobEventRead(BaseModel):
    id: int
    level: str
    stage: str
    message: str
    created_at: datetime


class JobRead(BaseModel):
    id: int
    title: str
    input_mode: str
    status: str
    stage: str
    provider: str
    video_model_key: str
    prompt: Optional[str] = None
    aspect_ratio: str
    audio_loop_count: int
    target_duration_seconds: Optional[float] = None
    clip_duration_seconds: Optional[float] = None
    error_message: Optional[str] = None
    youtube_publish_requested: bool
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None
    image_asset: AssetRead
    source_video_asset: Optional[AssetRead] = None
    audio_assets: List[AssetRead]
    soundtrack_asset: Optional[AssetRead] = None
    clip_asset: Optional[AssetRead] = None
    final_video_asset: Optional[AssetRead] = None
    youtube_publication: Optional[YouTubePublicationRead] = None
    state: JobStateRead
    actions: JobActionsRead


class JobDetailRead(JobRead):
    events: List[JobEventRead]


class RetryResponse(BaseModel):
    job_id: int
    message: str


class DeleteResponse(BaseModel):
    job_id: int
    deleted: bool
    message: str


class YoutubePublishResponse(BaseModel):
    job_id: int
    message: str
    enabled: bool
    publication: Optional[YouTubePublicationRead] = None
