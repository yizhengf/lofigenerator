import logging
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.database import Base, engine
from app.routers import assets, jobs, settings as settings_router, uploads, video_models, youtube
from app.services.job_runner import JobWorker, recover_interrupted_jobs
from app.services.storage import ensure_storage_dirs


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

settings = get_settings()
worker = JobWorker()
ensure_storage_dirs()


def ensure_runtime_migrations() -> None:
    if not settings.database_url.startswith("sqlite:///"):
        return
    db_path = Path(settings.database_url.replace("sqlite:///", "", 1))
    if not db_path.exists():
        return

    with sqlite3.connect(db_path) as connection:
        existing_tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        if "generation_jobs" in existing_tables:
            columns = {
                row[1]
                for row in connection.execute("PRAGMA table_info(generation_jobs)").fetchall()
            }
            if "input_mode" not in columns:
                connection.execute(
                    "ALTER TABLE generation_jobs ADD COLUMN input_mode TEXT NOT NULL DEFAULT 'image_to_video'"
                )
            if "source_video_asset_id" not in columns:
                connection.execute(
                    "ALTER TABLE generation_jobs ADD COLUMN source_video_asset_id INTEGER"
                )
            if "youtube_publish_requested" not in columns:
                connection.execute(
                    "ALTER TABLE generation_jobs ADD COLUMN youtube_publish_requested BOOLEAN NOT NULL DEFAULT 0"
                )

        if "youtube_accounts" in existing_tables:
            account_columns = {
                row[1]
                for row in connection.execute("PRAGMA table_info(youtube_accounts)").fetchall()
            }
            if "google_account_email" not in account_columns:
                connection.execute(
                    "ALTER TABLE youtube_accounts ADD COLUMN google_account_email TEXT"
                )
            if "google_account_name" not in account_columns:
                connection.execute(
                    "ALTER TABLE youtube_accounts ADD COLUMN google_account_name TEXT"
                )
            if "google_account_picture" not in account_columns:
                connection.execute(
                    "ALTER TABLE youtube_accounts ADD COLUMN google_account_picture TEXT"
                )

        if "youtube_publications" in existing_tables:
            publication_columns = {
                row[1]
                for row in connection.execute("PRAGMA table_info(youtube_publications)").fetchall()
            }
            if "youtube_account_id" not in publication_columns:
                connection.execute(
                    "ALTER TABLE youtube_publications ADD COLUMN youtube_account_id INTEGER"
                )
            if "attempt_count" not in publication_columns:
                connection.execute(
                    "ALTER TABLE youtube_publications ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0"
                )
        connection.commit()


ensure_runtime_migrations()


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_storage_dirs()
    Base.metadata.create_all(bind=engine)
    ensure_runtime_migrations()
    recover_interrupted_jobs()
    worker.start()
    try:
        yield
    finally:
        worker.stop()


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=settings.storage_dir), name="media")

app.include_router(uploads.router)
app.include_router(assets.router)
app.include_router(video_models.router)
app.include_router(settings_router.router)
app.include_router(jobs.router)
app.include_router(youtube.router)


@app.get("/")
def root():
    return {
        "message": "LoFi 视频工作台 API",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "ok"}
