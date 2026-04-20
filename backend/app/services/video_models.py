from dataclasses import dataclass
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class VideoModel:
    key: str
    label: str
    provider: str
    endpoint_id: str
    description: str
    estimated_clip_seconds: float
    supported_aspect_ratios: List[str]
    estimated_cost_usd: float
    pricing_label: str
    image_field: str = "image_url"
    extra_payload: Optional[Dict[str, Any]] = None

    def build_payload(self, image_data_uri: str, prompt: str, aspect_ratio: str) -> dict:
        payload = {
            self.image_field: image_data_uri,
            "prompt": prompt,
        }
        if self.extra_payload:
            payload.update(self.extra_payload)
        if self.image_field == "start_image_url":
            payload.setdefault("aspect_ratio", aspect_ratio)
        return payload


VIDEO_MODELS: Dict[str, VideoModel] = {
    "fal_wan_v22_5b": VideoModel(
        key="fal_wan_v22_5b",
        label="Wan 2.2 5B",
        provider="fal",
        endpoint_id="fal-ai/wan/v2.2-5b/image-to-video",
        description="fal.ai 的 5 秒級圖片轉影片模型，適合 LoFi 循環片段。",
        estimated_clip_seconds=5.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.15,
        pricing_label="约 $0.15 / 次短片生成",
    ),
    "fal_wan_pro": VideoModel(
        key="fal_wan_pro",
        label="Wan Pro",
        provider="fal",
        endpoint_id="fal-ai/wan-pro/image-to-video",
        description="較高品質的圖片轉影片模型，適合需要更多運鏡細節的場景。",
        estimated_clip_seconds=5.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.80,
        pricing_label="约 $0.80 / 5 秒短片",
    ),
    "fal_pixverse_v45_720p": VideoModel(
        key="fal_pixverse_v45_720p",
        label="PixVerse 4.5 · 720p",
        provider="fal",
        endpoint_id="fal-ai/pixverse/v4.5/image-to-video",
        description="常用的高性价比图片转视频模型，适合氛围循环片段。",
        estimated_clip_seconds=5.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.20,
        pricing_label="约 $0.20 / 5 秒短片（720p）",
        extra_payload={
            "model": "v4.5",
            "resolution": "720p",
            "duration": "5",
            "generate_audio_switch": False,
        },
    ),
    "fal_pixverse_v45_1080p": VideoModel(
        key="fal_pixverse_v45_1080p",
        label="PixVerse 4.5 · 1080p",
        provider="fal",
        endpoint_id="fal-ai/pixverse/v4.5/image-to-video",
        description="更高分辨率的 PixVerse 版本，适合更清晰的背景动画。",
        estimated_clip_seconds=5.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.40,
        pricing_label="约 $0.40 / 5 秒短片（1080p）",
        extra_payload={
            "model": "v4.5",
            "resolution": "1080p",
            "duration": "5",
            "generate_audio_switch": False,
        },
    ),
    "fal_minimax_video01": VideoModel(
        key="fal_minimax_video01",
        label="MiniMax Video‑01",
        provider="fal",
        endpoint_id="fal-ai/minimax/video-01/image-to-video",
        description="热门通用型图片转视频模型，适合自然运动和镜头感更强的场景。",
        estimated_clip_seconds=6.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.50,
        pricing_label="约 $0.50 / 次短片生成",
    ),
    "fal_kling_v25_turbo": VideoModel(
        key="fal_kling_v25_turbo",
        label="Kling 2.5 Turbo",
        provider="fal",
        endpoint_id="fal-ai/kling-video/v2.5-turbo/standard/image-to-video",
        description="热门的通用型高动态视频模型，运动表现和镜头流畅度更强。",
        estimated_clip_seconds=5.0,
        supported_aspect_ratios=["16:9", "9:16", "1:1"],
        estimated_cost_usd=0.21,
        pricing_label="约 $0.21 / 5 秒短片",
        extra_payload={
            "duration": "5",
        },
    ),
}


def list_video_models() -> List[VideoModel]:
    return list(VIDEO_MODELS.values())


def get_video_model(key: str) -> VideoModel:
    model = VIDEO_MODELS.get(key)
    if model is None:
        raise KeyError(f"找不到影片模型：{key}")
    return model
