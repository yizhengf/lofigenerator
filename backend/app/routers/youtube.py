from __future__ import annotations

from typing import Optional
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import YouTubeAccount
from app.schemas import YouTubeAccountRead, YouTubeAccountsRead, YouTubeDisconnectResponse
from app.services.youtube import (
    YouTubeApiError,
    build_authorize_url,
    exchange_code_for_tokens,
    parse_state_token,
    revoke_account,
    upsert_accounts_from_tokens,
    youtube_is_configured,
)


router = APIRouter(prefix="/api/v1/youtube", tags=["youtube"])
settings = get_settings()


def _serialize_account(account: YouTubeAccount) -> YouTubeAccountRead:
    scopes = [scope for scope in (account.scope or "").split(" ") if scope]
    return YouTubeAccountRead(
        id=account.id,
        channel_id=account.channel_id,
        channel_title=account.channel_title,
        channel_handle=account.channel_handle,
        thumbnail_url=account.thumbnail_url,
        google_account_email=account.google_account_email,
        google_account_name=account.google_account_name,
        google_account_picture=account.google_account_picture,
        connected_at=account.connected_at,
        scopes=scopes,
    )


@router.get("/accounts", response_model=YouTubeAccountsRead)
def list_youtube_accounts(db: Session = Depends(get_db)):
    if not youtube_is_configured():
        return YouTubeAccountsRead(oauth_configured=False, accounts=[])
    accounts = db.query(YouTubeAccount).order_by(YouTubeAccount.connected_at.desc()).all()
    return YouTubeAccountsRead(
        oauth_configured=True,
        accounts=[_serialize_account(account) for account in accounts],
    )


@router.get("/connect")
def connect_youtube_channel(
    redirect_to: Optional[str] = Query(default=None),
):
    if not youtube_is_configured():
        raise HTTPException(status_code=400, detail="尚未设置 YouTube OAuth 凭证")

    target = redirect_to or f"{settings.frontend_app_url.rstrip('/')}/youtube"
    try:
        auth_url = build_authorize_url(target)
    except YouTubeApiError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return RedirectResponse(auth_url, status_code=302)


@router.get("/callback")
def youtube_oauth_callback(
    code: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    error: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    redirect_base = f"{settings.frontend_app_url.rstrip('/')}/youtube"
    redirect_query: dict[str, str] = {}

    try:
        if error:
            raise YouTubeApiError(f"Google OAuth 返回错误：{error}")
        if not code or not state:
            raise YouTubeApiError("缺少 OAuth 授权响应参数。")

        state_payload = parse_state_token(state)
        redirect_base = state_payload.get("redirect_to") or redirect_base

        token_payload = exchange_code_for_tokens(code)
        accounts = upsert_accounts_from_tokens(db, token_payload)
        redirect_query["youtube"] = "connected"
        redirect_query["count"] = str(len(accounts))
    except YouTubeApiError as exc:
        redirect_query["youtube"] = "error"
        redirect_query["message"] = str(exc)

    location = f"{redirect_base}?{urlencode(redirect_query)}"
    return RedirectResponse(location, status_code=302)


@router.delete("/accounts/{account_id}", response_model=YouTubeDisconnectResponse)
def disconnect_youtube_account(account_id: int, db: Session = Depends(get_db)):
    account = db.query(YouTubeAccount).filter(YouTubeAccount.id == account_id).first()
    if account is not None:
        revoke_account(account)
        db.delete(account)
        db.commit()
    return YouTubeDisconnectResponse(disconnected=True)
