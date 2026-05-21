from __future__ import annotations

from typing import Optional

from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import AppSetting


settings = get_settings()
FAL_API_KEY_SETTING = "fal_api_key"


def get_setting(db: Session, setting_key: str) -> Optional[AppSetting]:
    return db.query(AppSetting).filter(AppSetting.setting_key == setting_key).first()


def get_setting_value(db: Session, setting_key: str) -> Optional[str]:
    record = get_setting(db, setting_key)
    if record is None:
        return None
    return (record.setting_value or "").strip() or None


def set_setting_value(db: Session, setting_key: str, setting_value: str) -> AppSetting:
    record = get_setting(db, setting_key)
    if record is None:
        record = AppSetting(setting_key=setting_key)
    record.setting_value = setting_value.strip()
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def delete_setting(db: Session, setting_key: str) -> None:
    record = get_setting(db, setting_key)
    if record is None:
        return
    db.delete(record)
    db.commit()


def mask_secret(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    if len(value) <= 8:
        return "*" * len(value)
    return f"{value[:4]}••••{value[-4:]}"


def get_fal_key_status(db: Session) -> dict:
    db_value = get_setting_value(db, FAL_API_KEY_SETTING)
    env_value = (settings.fal_key or "").strip() or None
    resolved_value = db_value or env_value
    source = "database" if db_value else "environment" if env_value else "missing"
    return {
        "configured": bool(resolved_value),
        "masked_value": mask_secret(resolved_value),
        "source": source,
    }


def save_fal_key(db: Session, api_key: str) -> dict:
    normalized = api_key.strip()
    if normalized:
        set_setting_value(db, FAL_API_KEY_SETTING, normalized)
        return {
            "configured": True,
            "masked_value": mask_secret(normalized),
            "source": "database",
            "message": "Fal API Key 已保存。",
        }

    delete_setting(db, FAL_API_KEY_SETTING)
    env_value = (settings.fal_key or "").strip() or None
    if env_value:
        return {
            "configured": True,
            "masked_value": mask_secret(env_value),
            "source": "environment",
            "message": "已清除自定义 Fal API Key，当前回退为环境变量配置。",
        }

    return {
        "configured": False,
        "masked_value": None,
        "source": "missing",
        "message": "已清除 Fal API Key。",
    }


def resolve_fal_key(db: Session) -> str:
    return get_setting_value(db, FAL_API_KEY_SETTING) or settings.fal_key
