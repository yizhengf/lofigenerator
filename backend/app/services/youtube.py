import base64
import hashlib
import hmac
import json
import logging
import re
import time
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Iterable, Optional, Tuple
from urllib.parse import urlencode

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import YouTubeAccount, YouTubePublication


logger = logging.getLogger(__name__)
settings = get_settings()

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"
YOUTUBE_UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos"
UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024
UPLOAD_RETRY_LIMIT = 5
RANGE_PATTERN = re.compile(r"bytes=(\d+)-(\d+)")


class YouTubeApiError(RuntimeError):
    pass


def youtube_is_configured() -> bool:
    return bool(settings.youtube_client_id and settings.youtube_client_secret)


def get_backend_public_base_url() -> str:
    return settings.public_api_base_url.rstrip("/") or "http://127.0.0.1:8000"


def get_callback_url() -> str:
    return f"{get_backend_public_base_url()}/api/v1/youtube/callback"


def _urlsafe_b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("utf-8").rstrip("=")


def _urlsafe_b64decode(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(f"{value}{padding}".encode("utf-8"))


def _sign_value(value: str) -> str:
    signature = hmac.new(settings.app_secret.encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()
    return signature


def create_state_token(redirect_to: str) -> str:
    payload = {
        "redirect_to": redirect_to,
        "ts": int(time.time()),
    }
    encoded = _urlsafe_b64encode(json.dumps(payload).encode("utf-8"))
    signature = _sign_value(encoded)
    return f"{encoded}.{signature}"


def parse_state_token(state: str) -> dict[str, Any]:
    try:
        encoded, signature = state.split(".", 1)
    except ValueError as exc:
        raise YouTubeApiError("OAuth state 格式不正確。") from exc

    if not hmac.compare_digest(signature, _sign_value(encoded)):
        raise YouTubeApiError("OAuth state 驗證失敗。")

    payload = json.loads(_urlsafe_b64decode(encoded).decode("utf-8"))
    if int(time.time()) - int(payload.get("ts", 0)) > 900:
        raise YouTubeApiError("OAuth state 已逾時，請重新綁定。")
    return payload


def build_authorize_url(redirect_to: str) -> str:
    if not youtube_is_configured():
        raise YouTubeApiError("尚未設定 YouTube OAuth 憑證。")

    query = urlencode(
        {
            "client_id": settings.youtube_client_id,
            "redirect_uri": get_callback_url(),
            "response_type": "code",
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "scope": " ".join(settings.youtube_oauth_scopes),
            "state": create_state_token(redirect_to),
        }
    )
    return f"{GOOGLE_AUTH_URL}?{query}"


def _token_request(data: dict[str, str]) -> dict[str, Any]:
    try:
        response = httpx.post(GOOGLE_TOKEN_URL, data=data, timeout=30.0)
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise YouTubeApiError(f"向 Google 交換 token 失敗：{exc}") from exc
    return response.json()


def exchange_code_for_tokens(code: str) -> dict[str, Any]:
    return _token_request(
        {
            "code": code,
            "client_id": settings.youtube_client_id,
            "client_secret": settings.youtube_client_secret,
            "redirect_uri": get_callback_url(),
            "grant_type": "authorization_code",
        }
    )


def refresh_access_token(account: YouTubeAccount) -> dict[str, Any]:
    if not account.refresh_token:
        raise YouTubeApiError("目前帳號缺少 refresh token，請重新綁定 YouTube。")

    return _token_request(
        {
            "client_id": settings.youtube_client_id,
            "client_secret": settings.youtube_client_secret,
            "refresh_token": account.refresh_token,
            "grant_type": "refresh_token",
        }
    )


def _api_request(method: str, url: str, access_token: str, **kwargs: Any) -> dict[str, Any]:
    headers = kwargs.pop("headers", {})
    headers["Authorization"] = f"Bearer {access_token}"
    try:
        response = httpx.request(method, url, headers=headers, timeout=60.0, **kwargs)
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.text
        raise YouTubeApiError(f"YouTube API 請求失敗：{detail}") from exc
    except httpx.HTTPError as exc:
        raise YouTubeApiError(f"YouTube API 連線失敗：{exc}") from exc

    if response.content:
        return response.json()
    return {}


def fetch_google_profile(access_token: str) -> dict[str, Any]:
    payload = _api_request("GET", GOOGLE_USERINFO_URL, access_token)
    return {
        "email": payload.get("email"),
        "name": payload.get("name"),
        "picture": payload.get("picture"),
    }


def fetch_channel_infos(access_token: str) -> list[dict[str, Any]]:
    payload = _api_request(
        "GET",
        f"{YOUTUBE_API_BASE}/channels",
        access_token,
        params={"part": "snippet", "mine": "true"},
    )
    items = payload.get("items", [])
    if not items:
        raise YouTubeApiError("目前 Google 帳號下找不到可用的 YouTube 頻道。")
    channels = []
    for item in items:
        snippet = item.get("snippet", {})
        thumbnails = snippet.get("thumbnails", {})
        thumbnail_url = None
        for key in ("high", "medium", "default"):
            if key in thumbnails and thumbnails[key].get("url"):
                thumbnail_url = thumbnails[key]["url"]
                break
        channels.append(
            {
                "channel_id": item.get("id"),
                "channel_title": snippet.get("title") or "未命名頻道",
                "channel_handle": snippet.get("customUrl"),
                "thumbnail_url": thumbnail_url,
            }
        )
    return channels


def fetch_video_status(access_token: str, video_id: str) -> dict[str, Any]:
    payload = _api_request(
        "GET",
        f"{YOUTUBE_API_BASE}/videos",
        access_token,
        params={"part": "status,processingDetails,snippet", "id": video_id},
    )
    items = payload.get("items", [])
    if not items:
        raise YouTubeApiError("YouTube 未返回该视频的状态信息。")
    item = items[0]
    status = item.get("status", {})
    processing = item.get("processingDetails", {})
    return {
        "video_id": item.get("id"),
        "upload_status": status.get("uploadStatus"),
        "privacy_status": status.get("privacyStatus"),
        "processing_status": processing.get("processingStatus"),
    }


def upsert_accounts_from_tokens(db: Session, token_payload: dict[str, Any]) -> list[YouTubeAccount]:
    access_token = token_payload["access_token"]
    refresh_token = token_payload.get("refresh_token")
    scope = token_payload.get("scope", "")
    expires_in = int(token_payload.get("expires_in", 3600))
    profile = fetch_google_profile(access_token)
    channels = fetch_channel_infos(access_token)
    accounts: list[YouTubeAccount] = []

    for channel in channels:
        account = db.query(YouTubeAccount).filter(YouTubeAccount.channel_id == channel["channel_id"]).first()
        if account is None:
            account = YouTubeAccount(
                channel_id=channel["channel_id"],
                channel_title=channel["channel_title"],
                channel_handle=channel["channel_handle"],
                thumbnail_url=channel["thumbnail_url"],
                google_account_email=profile.get("email"),
                google_account_name=profile.get("name"),
                google_account_picture=profile.get("picture"),
                access_token=access_token,
                refresh_token=refresh_token or "",
                token_expiry=datetime.utcnow() + timedelta(seconds=expires_in),
                scope=scope,
            )
        else:
            account.channel_title = channel["channel_title"]
            account.channel_handle = channel["channel_handle"]
            account.thumbnail_url = channel["thumbnail_url"]
            account.google_account_email = profile.get("email")
            account.google_account_name = profile.get("name")
            account.google_account_picture = profile.get("picture")
            account.access_token = access_token
            if refresh_token:
                account.refresh_token = refresh_token
            account.token_expiry = datetime.utcnow() + timedelta(seconds=expires_in)
            account.scope = scope or account.scope
            account.updated_at = datetime.utcnow()
        db.add(account)
        accounts.append(account)

    db.commit()
    for account in accounts:
        db.refresh(account)
    return accounts


def ensure_valid_access_token(db: Session, account: YouTubeAccount) -> str:
    if account.token_expiry and account.token_expiry > datetime.utcnow() + timedelta(seconds=60):
        return account.access_token

    token_payload = refresh_access_token(account)
    account.access_token = token_payload["access_token"]
    account.token_expiry = datetime.utcnow() + timedelta(seconds=int(token_payload.get("expires_in", 3600)))
    if token_payload.get("scope"):
        account.scope = token_payload["scope"]
    account.updated_at = datetime.utcnow()
    db.add(account)
    db.commit()
    db.refresh(account)
    return account.access_token


def revoke_account(account: YouTubeAccount) -> None:
    try:
        httpx.post(GOOGLE_REVOKE_URL, data={"token": account.refresh_token or account.access_token}, timeout=20.0)
    except httpx.HTTPError:
        logger.warning("Failed to revoke Google token for channel %s", account.channel_id)


def _stream_file(path: Path, chunk_size: int = 1024 * 1024) -> Iterable[bytes]:
    with path.open("rb") as handle:
        while True:
            chunk = handle.read(chunk_size)
            if not chunk:
                break
            yield chunk


def _build_auth_headers(access_token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {access_token}"}


def _parse_uploaded_end(response: httpx.Response) -> int:
    range_header = response.headers.get("Range", "")
    match = RANGE_PATTERN.fullmatch(range_header.strip())
    if not match:
        return -1
    return int(match.group(2))


def _start_resumable_upload(access_token: str, metadata: dict[str, Any], video_path: Path, mime_type: str) -> str:
    headers = {
        **_build_auth_headers(access_token),
        "Content-Type": "application/json",
        "X-Upload-Content-Type": mime_type,
        "X-Upload-Content-Length": str(video_path.stat().st_size),
    }

    last_error: Optional[Exception] = None
    for attempt in range(1, UPLOAD_RETRY_LIMIT + 1):
        try:
            create_response = httpx.post(
                YOUTUBE_UPLOAD_URL,
                params={"part": "snippet,status", "uploadType": "resumable"},
                headers=headers,
                json=metadata,
                timeout=httpx.Timeout(60.0, connect=30.0, write=60.0, read=60.0),
            )
            create_response.raise_for_status()
            upload_url = create_response.headers.get("Location")
            if not upload_url:
                raise YouTubeApiError("YouTube 没有返回 resumable upload 的 Location。")
            return upload_url
        except httpx.HTTPStatusError as exc:
            raise YouTubeApiError(f"建立 YouTube 上传任务失败：{exc.response.text}") from exc
        except (httpx.HTTPError, YouTubeApiError) as exc:
            last_error = exc
            if attempt >= UPLOAD_RETRY_LIMIT:
                break
            time.sleep(min(2 ** attempt, 10))

    raise YouTubeApiError(f"连接 YouTube 上传端点失败：{last_error}") from last_error


def _probe_upload_status(upload_url: str, total_size: int, access_token: str) -> Tuple[int, Optional[dict[str, Any]]]:
    response = httpx.put(
        upload_url,
        headers={
            **_build_auth_headers(access_token),
            "Content-Length": "0",
            "Content-Range": f"bytes */{total_size}",
        },
        content=b"",
        timeout=httpx.Timeout(60.0, connect=30.0, write=30.0, read=60.0),
    )

    if response.status_code in {200, 201}:
        return total_size, response.json() if response.content else {}
    if response.status_code == 308:
        uploaded_end = _parse_uploaded_end(response)
        return uploaded_end + 1, None
    if 500 <= response.status_code < 600:
        return -1, None
    raise YouTubeApiError(f"查询 YouTube 上传状态失败：{response.text}")


def _upload_video_in_chunks(upload_url: str, access_token: str, video_path: Path, mime_type: str) -> dict[str, Any]:
    total_size = video_path.stat().st_size
    offset = 0

    with video_path.open("rb") as handle:
        while offset < total_size:
            chunk = handle.read(UPLOAD_CHUNK_SIZE)
            if not chunk:
                break

            start = offset
            end = start + len(chunk) - 1
            last_error: Optional[Exception] = None

            for attempt in range(1, UPLOAD_RETRY_LIMIT + 1):
                try:
                    response = httpx.put(
                        upload_url,
                        headers={
                            **_build_auth_headers(access_token),
                            "Content-Type": mime_type,
                            "Content-Length": str(len(chunk)),
                            "Content-Range": f"bytes {start}-{end}/{total_size}",
                        },
                        content=chunk,
                        timeout=httpx.Timeout(300.0, connect=30.0, write=300.0, read=300.0),
                    )

                    if response.status_code in {200, 201}:
                        return response.json()
                    if response.status_code == 308:
                        offset = _parse_uploaded_end(response) + 1
                        handle.seek(offset)
                        break
                    if 500 <= response.status_code < 600:
                        raise httpx.HTTPStatusError(
                            f"Server error {response.status_code}",
                            request=response.request,
                            response=response,
                        )
                    raise YouTubeApiError(f"上传视频到 YouTube 失败：{response.text}")
                except httpx.HTTPError as exc:
                    last_error = exc
                    try:
                        resumed_offset, final_payload = _probe_upload_status(upload_url, total_size, access_token)
                    except (httpx.HTTPError, YouTubeApiError):
                        resumed_offset, final_payload = -1, None

                    if final_payload is not None:
                        return final_payload

                    if resumed_offset > end:
                        offset = resumed_offset
                        handle.seek(offset)
                        break

                    if attempt >= UPLOAD_RETRY_LIMIT:
                        raise YouTubeApiError(f"上传视频到 YouTube 时连接失败：{exc}") from exc

                    handle.seek(start)
                    time.sleep(min(2 ** attempt, 12))
            else:
                raise YouTubeApiError(f"上传视频到 YouTube 时连接失败：{last_error}")

    final_offset, final_payload = _probe_upload_status(upload_url, total_size, access_token)
    if final_payload is not None:
        return final_payload
    if final_offset >= total_size:
        raise YouTubeApiError("YouTube 已接收完整文件，但未返回最终视频信息。")
    raise YouTubeApiError("视频上传未完成，YouTube 返回的进度不足。")


def upload_video(
    db: Session,
    account: YouTubeAccount,
    publication: YouTubePublication,
    video_path: Path,
    mime_type: str = "video/mp4",
) -> dict[str, Any]:
    access_token = ensure_valid_access_token(db, account)
    metadata = {
        "snippet": {
            "title": publication.title,
            "description": publication.description or "",
            "tags": json.loads(publication.tags_json) if publication.tags_json else [],
        },
        "status": {
            "privacyStatus": publication.privacy_status,
            "selfDeclaredMadeForKids": False,
        },
    }
    upload_url = _start_resumable_upload(access_token, metadata, video_path, mime_type)
    payload = _upload_video_in_chunks(upload_url, access_token, video_path, mime_type)
    video_id = payload.get("id")
    if not video_id:
        raise YouTubeApiError(f"YouTube 上傳成功，但回應缺少影片 ID：{payload}")

    result = {
        "video_id": video_id,
        "video_url": f"https://www.youtube.com/watch?v={video_id}",
        "payload": payload,
    }
    try:
        result["status"] = fetch_video_status(access_token, video_id)
    except YouTubeApiError as exc:
        logger.warning("Failed to fetch uploaded video status for %s: %s", video_id, exc)
    return result
