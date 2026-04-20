type StatusPillProps = {
  status: string;
};

const LABELS: Record<string, string> = {
  queued: "排队中",
  retry_requested: "等待重试",
  running: "处理中",
  completed: "已完成",
  failed: "失败",
  preparing_audio: "音频处理中",
  submitting_video_generation: "提交视频生成",
  waiting_video_generation: "等待视频完成",
  downloading_generated_clip: "下载短片",
  preparing_video_source: "整理本地短片",
  merging_audio_video: "合成长视频",
  uploading: "上传中",
  published: "已发布",
};

export function StatusPill({ status }: StatusPillProps) {
  const label = LABELS[status] || status;
  return <span className={`status-pill status-${status}`}>{label}</span>;
}
