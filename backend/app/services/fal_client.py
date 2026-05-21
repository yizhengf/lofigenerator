from typing import Any, Dict

import httpx

from app.database import SessionLocal
from app.config import get_settings
from app.services.app_settings import resolve_fal_key


settings = get_settings()


class FalApiError(RuntimeError):
    pass


class FalClient:
    def __init__(self) -> None:
        self.api_base = settings.fal_api_base.rstrip("/")
        db = SessionLocal()
        try:
            self.api_key = resolve_fal_key(db)
        finally:
            db.close()

    def _headers(self) -> Dict[str, str]:
        if not self.api_key:
            raise FalApiError("尚未设置 Fal API Key，无法提交视频生成任务。")
        return {
            "Authorization": f"Key {self.api_key}",
            "Content-Type": "application/json",
        }

    def submit(self, endpoint_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        with httpx.Client(timeout=120.0) as client:
            response = client.post(
                f"{self.api_base}/{endpoint_id}",
                headers=self._headers(),
                json=payload,
            )
            if response.is_error:
                raise FalApiError(f"fal.ai 提交失败：{response.status_code} {response.text}")
            return response.json()

    def get_status(self, status_url: str) -> Dict[str, Any]:
        with httpx.Client(timeout=120.0) as client:
            response = client.get(status_url, headers=self._headers())
            if response.is_error:
                raise FalApiError(f"fal.ai 状态查询失败：{response.status_code} {response.text}")
            return response.json()

    def get_result(self, response_url: str) -> Dict[str, Any]:
        with httpx.Client(timeout=120.0) as client:
            response = client.get(response_url, headers=self._headers())
            if response.is_error:
                raise FalApiError(f"fal.ai 结果读取失败：{response.status_code} {response.text}")
            return response.json()
