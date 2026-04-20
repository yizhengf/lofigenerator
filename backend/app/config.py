import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path


def load_local_env() -> None:
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        os.environ.setdefault(key, value)


load_local_env()


@dataclass(frozen=True)
class Settings:
    app_name: str
    api_v1_prefix: str
    backend_dir: Path
    storage_dir: Path
    uploads_dir: Path
    generated_dir: Path
    work_dir: Path
    database_url: str
    fal_api_base: str
    fal_key: str
    fal_poll_interval_seconds: float
    worker_poll_interval_seconds: float
    max_fal_wait_seconds: int
    public_api_base_url: str
    frontend_app_url: str
    app_secret: str
    youtube_client_id: str
    youtube_client_secret: str
    youtube_oauth_scopes: tuple[str, ...]
    youtube_publish_retry_limit: int
    youtube_processing_poll_interval_seconds: float


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    backend_dir = Path(__file__).resolve().parents[1]
    storage_dir = Path(os.getenv("STORAGE_DIR", backend_dir / "storage"))
    uploads_dir = storage_dir / "uploads"
    generated_dir = storage_dir / "generated"
    work_dir = storage_dir / "work"

    database_path = backend_dir / "app.db"
    database_url = os.getenv("DATABASE_URL", f"sqlite:///{database_path}")

    return Settings(
        app_name="LoFi 影片工作台 API",
        api_v1_prefix="/api/v1",
        backend_dir=backend_dir,
        storage_dir=storage_dir,
        uploads_dir=uploads_dir,
        generated_dir=generated_dir,
        work_dir=work_dir,
        database_url=database_url,
        fal_api_base=os.getenv("FAL_API_BASE", "https://queue.fal.run"),
        fal_key=os.getenv("FAL_KEY", ""),
        fal_poll_interval_seconds=float(os.getenv("FAL_POLL_INTERVAL_SECONDS", "4")),
        worker_poll_interval_seconds=float(os.getenv("WORKER_POLL_INTERVAL_SECONDS", "2")),
        max_fal_wait_seconds=int(os.getenv("MAX_FAL_WAIT_SECONDS", "1200")),
        public_api_base_url=os.getenv("PUBLIC_API_BASE_URL", ""),
        frontend_app_url=os.getenv("FRONTEND_APP_URL", "http://127.0.0.1:3021"),
        app_secret=os.getenv("APP_SECRET", "lofi-video-studio-dev-secret"),
        youtube_client_id=os.getenv("YOUTUBE_CLIENT_ID", ""),
        youtube_client_secret=os.getenv("YOUTUBE_CLIENT_SECRET", ""),
        youtube_oauth_scopes=(
            "openid",
            "email",
            "profile",
            "https://www.googleapis.com/auth/youtube.upload",
            "https://www.googleapis.com/auth/youtube.readonly",
        ),
        youtube_publish_retry_limit=int(os.getenv("YOUTUBE_PUBLISH_RETRY_LIMIT", "2")),
        youtube_processing_poll_interval_seconds=float(os.getenv("YOUTUBE_PROCESSING_POLL_INTERVAL_SECONDS", "20")),
    )
