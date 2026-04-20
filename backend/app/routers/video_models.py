from fastapi import APIRouter

from app.schemas import VideoModelRead
from app.services.video_models import list_video_models


router = APIRouter(prefix="/api/v1/models", tags=["models"])


@router.get("/video", response_model=list[VideoModelRead])
def get_video_models():
    return [
        VideoModelRead(
            key=model.key,
            label=model.label,
            provider=model.provider,
            description=model.description,
            endpoint_id=model.endpoint_id,
            estimated_clip_seconds=model.estimated_clip_seconds,
            supported_aspect_ratios=model.supported_aspect_ratios,
            estimated_cost_usd=model.estimated_cost_usd,
            pricing_label=model.pricing_label,
        )
        for model in list_video_models()
    ]
