import base64
import json
import mimetypes
import subprocess
from pathlib import Path
from typing import Iterable, Optional, Sequence, Tuple

import httpx


ASPECT_RATIO_CANVAS = {
    "16:9": (1280, 720),
    "9:16": (720, 1280),
    "1:1": (1080, 1080),
}


def _run(command: Sequence[str]) -> None:
    subprocess.run(command, check=True, capture_output=True)


def _probe(file_path: Path) -> dict:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-print_format",
            "json",
            "-show_format",
            "-show_streams",
            str(file_path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def get_media_metadata(file_path: Path) -> Tuple[Optional[float], Optional[int], Optional[int]]:
    data = _probe(file_path)
    duration = None
    width = None
    height = None

    format_duration = data.get("format", {}).get("duration")
    if format_duration is not None:
        duration = round(float(format_duration), 3)

    for stream in data.get("streams", []):
        if stream.get("codec_type") == "video":
            width = stream.get("width")
            height = stream.get("height")
            break
    return duration, width, height


def write_concat_file(paths: Iterable[Path], file_path: Path) -> None:
    lines = []
    for path in paths:
        escaped = str(path).replace("'", "'\\''")
        lines.append(f"file '{escaped}'")
    file_path.write_text("\n".join(lines), encoding="utf-8")


def concat_audio_segments(audio_paths: Sequence[Path], loop_count: int, output_path: Path) -> None:
    repeated_paths = list(audio_paths) * loop_count
    concat_list_path = output_path.parent / "audio_concat.txt"
    write_concat_file(repeated_paths, concat_list_path)
    _run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list_path),
            "-vn",
            "-c:a",
            "libmp3lame",
            "-q:a",
            "2",
            str(output_path),
        ]
    )


def normalize_image_to_aspect(input_path: Path, aspect_ratio: str, output_path: Path) -> None:
    width, height = ASPECT_RATIO_CANVAS[aspect_ratio]
    filter_expr = (
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black"
    )
    _run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(input_path),
            "-vf",
            filter_expr,
            str(output_path),
        ]
    )


def normalize_video_to_aspect(input_path: Path, aspect_ratio: str, output_path: Path) -> None:
    width, height = ASPECT_RATIO_CANVAS[aspect_ratio]
    filter_expr = (
        f"scale={width}:{height}:force_original_aspect_ratio=decrease,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=black"
    )
    _run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(input_path),
            "-vf",
            filter_expr,
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
    )


def extract_video_frame(input_path: Path, output_path: Path) -> None:
    _run(
        [
            "ffmpeg",
            "-y",
            "-ss",
            "0.1",
            "-i",
            str(input_path),
            "-frames:v",
            "1",
            str(output_path),
        ]
    )


def merge_looped_video_and_audio(video_path: Path, audio_path: Path, output_path: Path) -> None:
    _run(
        [
            "ffmpeg",
            "-y",
            "-stream_loop",
            "-1",
            "-i",
            str(video_path),
            "-i",
            str(audio_path),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-shortest",
            "-movflags",
            "+faststart",
            str(output_path),
        ]
    )


def file_to_data_uri(file_path: Path, mime_type: Optional[str] = None) -> str:
    detected_mime = mime_type or mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
    encoded = base64.b64encode(file_path.read_bytes()).decode("ascii")
    return f"data:{detected_mime};base64,{encoded}"


def download_file(url: str, output_path: Path) -> None:
    with httpx.stream("GET", url, follow_redirects=True, timeout=120.0) as response:
        response.raise_for_status()
        with output_path.open("wb") as file_obj:
            for chunk in response.iter_bytes():
                file_obj.write(chunk)
