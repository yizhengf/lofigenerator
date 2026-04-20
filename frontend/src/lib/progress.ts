import { Job } from "@/lib/types";

export type JobProgress = {
  value: number;
  label: string;
  eta: string;
};

const ACTIVE_STAGES: Record<string, { value: number; label: string }> = {
  queued: { value: 0.08, label: "等待处理" },
  retry_requested: { value: 0.08, label: "等待重试" },
  preparing_audio: { value: 0.28, label: "音频处理中" },
  submitting_video_generation: { value: 0.42, label: "提交短视频生成" },
  waiting_video_generation: { value: 0.54, label: "短视频生成中" },
  downloading_generated_clip: { value: 0.66, label: "下载短片素材" },
  preparing_video_source: { value: 0.52, label: "整理视频素材" },
  merging_audio_video: { value: 0.82, label: "合成长视频" },
  completed: { value: 1, label: "已完成" },
  failed: { value: 1, label: "已失败" },
};

function minutesEta(job: Job): number {
  const duration = job.target_duration_seconds || 0;
  const base = Math.max(2, Math.round(duration / 90));
  switch (job.stage) {
    case "preparing_audio":
      return Math.min(6, base);
    case "submitting_video_generation":
    case "waiting_video_generation":
    case "downloading_generated_clip":
      return Math.max(3, Math.round(base * 0.8));
    case "preparing_video_source":
      return Math.max(2, Math.round(base * 0.7));
    case "merging_audio_video":
      return Math.max(4, Math.round(base * 1.2));
    default:
      return base;
  }
}

export function getJobProgress(job: Job): JobProgress {
  const progress = ACTIVE_STAGES[job.stage] || ACTIVE_STAGES[job.status] || { value: 0.16, label: job.stage };
  if (job.status === "completed") {
    return { value: 1, label: "已完成", eta: "已完成" };
  }
  if (job.status === "failed") {
    return { value: 1, label: "已失败", eta: "请查看日志" };
  }
  const etaMinutes = minutesEta(job);
  return {
    value: progress.value,
    label: progress.label,
    eta: `预计还需 ${etaMinutes} 分钟`,
  };
}
