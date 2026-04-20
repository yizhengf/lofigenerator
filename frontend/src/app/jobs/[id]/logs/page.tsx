"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { getJob } from "@/lib/api";
import { formatDateTimeWithSeconds } from "@/lib/time";
import { AppFrame } from "@/components/AppFrame";
import { JobDetail } from "@/lib/types";

const TERMINAL_STATUSES = new Set(["completed", "failed"]);
type EventFilter = "all" | "generate" | "publish" | "error";

type JobLogsPageProps = {
  params: {
    id: string;
  };
};

function stageLabel(stage: string) {
  const labels: Record<string, string> = {
    queued: "排队",
    retry_requested: "重试",
    preparing_audio: "音频",
    submitting_video_generation: "生成",
    waiting_video_generation: "生成",
    downloading_generated_clip: "生成",
    preparing_video_source: "素材",
    merging_audio_video: "合成",
    youtube_queued: "发布",
    youtube_uploading: "发布",
    youtube_processing: "发布",
    youtube_completed: "发布",
    youtube_failed: "发布",
    youtube_retry_requested: "发布",
  };
  return labels[stage] || stage;
}

export default function JobLogsPage({ params }: JobLogsPageProps) {
  const jobId = Number(params.id);
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");

  async function loadJob(showLoading = false) {
    if (!Number.isFinite(jobId)) return;
    if (showLoading) setLoading(true);
    try {
      const detail = await getJob(jobId);
      setJob(detail);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "读取日志失败");
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  useEffect(() => {
    loadJob(true).catch(() => undefined);
  }, [jobId]);

  const shouldPoll = useMemo(() => {
    if (!job) return true;
    return !TERMINAL_STATUSES.has(job.status);
  }, [job]);

  useEffect(() => {
    if (!shouldPoll) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      loadJob().catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [jobId, shouldPoll]);

  const filteredEvents = useMemo(() => {
    if (!job) return [];
    return job.events.filter((event) => {
      if (eventFilter === "all") return true;
      if (eventFilter === "error") return event.level === "error";
      if (eventFilter === "publish") return event.stage.startsWith("youtube");
      return !event.stage.startsWith("youtube");
    });
  }, [eventFilter, job]);

  return (
    <AppFrame
      activeNav="jobs"
      actions={
        <>
          <Link className="secondary-link" href={`/jobs/${jobId}`}>
            返回详情
          </Link>
          <Link className="secondary-link" href="/jobs">
            任务列表
          </Link>
        </>
      }
      subtitle="查看生成与发布过程中的事件记录。"
      title={job ? `${job.title} / 日志` : "任务日志"}
    >
      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}

      <section className="surface-card log-shell">
        <div className="log-filter-bar">
          <div className="mode-tabs compact-tabs" role="tablist" aria-label="日志筛选">
            <button className={eventFilter === "all" ? "mode-tab active" : "mode-tab"} onClick={() => setEventFilter("all")} type="button">
              全部
            </button>
            <button className={eventFilter === "generate" ? "mode-tab active" : "mode-tab"} onClick={() => setEventFilter("generate")} type="button">
              生成
            </button>
            <button className={eventFilter === "publish" ? "mode-tab active" : "mode-tab"} onClick={() => setEventFilter("publish")} type="button">
              发布
            </button>
            <button className={eventFilter === "error" ? "mode-tab active" : "mode-tab"} onClick={() => setEventFilter("error")} type="button">
              错误
            </button>
          </div>
        </div>

        {loading && !job ? (
          <div className="empty-state-card">
            <strong>正在读取日志…</strong>
          </div>
        ) : filteredEvents.length ? (
          <div className="log-list">
            {filteredEvents.map((event) => (
              <article
                className={`log-row ${event.level === "error" ? "log-row-error" : ""}`}
                key={event.id}
              >
                <div className="log-row-meta">
                  <span>{stageLabel(event.stage)}</span>
                  <time>{formatDateTimeWithSeconds(event.created_at)}</time>
                </div>
                <strong>{event.message}</strong>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state-card">
            <strong>暂无日志</strong>
          </div>
        )}
      </section>
    </AppFrame>
  );
}
