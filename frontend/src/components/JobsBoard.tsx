"use client";

import Link from "next/link";
import { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";

import { deleteJob, getJobs, toAbsoluteUrl } from "@/lib/api";
import { getJobProgress } from "@/lib/progress";
import { formatRelativeLabel } from "@/lib/time";
import { formatDurationLabel } from "@/lib/ui-format";
import { Job } from "@/lib/types";
import { StatusPill } from "@/components/StatusPill";

type StatusFilter = "all" | "active" | "completed" | "failed";

const TERMINAL_STATUSES = new Set(["completed", "failed"]);

function getSourceLabel(job: Job) {
  return job.input_mode === "uploaded_video" ? "本地短片" : "图片生成";
}

function getPublishLabel(job: Job) {
  if (!job.youtube_publication) return "未发布";
  return (
    {
      queued: "等待发布",
      uploading: "上传中",
      processing: "YouTube 处理中",
      retry_requested: "自动重试中",
      published: "已发布",
      failed: "发布失败",
    }[job.youtube_publication.status] || job.youtube_publication.status
  );
}

function getDeleteState(job: Job, deletingId: number | null) {
  if (deletingId === job.id) {
    return { disabled: true, label: "删除中…", title: "正在删除任务" };
  }
  if (["queued", "uploading", "processing"].includes(job.youtube_publication?.status || "")) {
    return { disabled: true, label: "发布中", title: "YouTube 发布中的任务不能删除" };
  }
  if (job.youtube_publication?.status === "retry_requested") {
    return { disabled: true, label: "重试中", title: "YouTube 发布正在自动重试，暂时不能删除" };
  }
  if (!TERMINAL_STATUSES.has(job.status)) {
    return { disabled: true, label: "处理中", title: "进行中的任务不能删除" };
  }
  return { disabled: false, label: "删除", title: "删除任务" };
}

export function JobsBoard() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const deferredSearchText = useDeferredValue(searchText);

  async function loadJobs(showLoading = false) {
    if (showLoading) setLoading(true);
    try {
      const jobItems = await getJobs();
      startTransition(() => {
        setJobs(jobItems);
      });
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "读取任务失败");
    } finally {
      if (showLoading) setLoading(false);
    }
  }

  useEffect(() => {
    loadJobs(true).catch(() => undefined);
  }, []);

  const hasActiveJobs = jobs.some((job) => !TERMINAL_STATUSES.has(job.status));

  useEffect(() => {
    if (!hasActiveJobs) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      loadJobs().catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [hasActiveJobs]);

  const normalizedQuery = deferredSearchText.trim().toLowerCase();
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const matchesFilter =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
            ? !TERMINAL_STATUSES.has(job.status)
            : job.status === statusFilter;
      const matchesQuery =
        normalizedQuery.length === 0
          ? true
          : `${job.title} ${job.stage} ${job.video_model_key} ${job.aspect_ratio}`.toLowerCase().includes(normalizedQuery);
      return matchesFilter && matchesQuery;
    });
  }, [jobs, normalizedQuery, statusFilter]);

  const activeCount = jobs.filter((job) => !TERMINAL_STATUSES.has(job.status)).length;
  const completedCount = jobs.filter((job) => job.status === "completed").length;
  const failedCount = jobs.filter((job) => job.status === "failed").length;
  const publishingCount = jobs.filter((job) =>
    job.youtube_publication ? ["queued", "uploading", "processing", "retry_requested"].includes(job.youtube_publication.status) : false
  ).length;

  async function handleDelete(job: Job) {
    if (!window.confirm(`确认删除任务“${job.title}”吗？`)) return;
    setDeletingId(job.id);
    setErrorMessage("");
    try {
      await deleteJob(job.id);
      await loadJobs();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "删除任务失败");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="board-layout">
      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}

      <section className="stats-row">
        <article className="surface-card stat-tile">
          <span>全部任务</span>
          <strong>{jobs.length}</strong>
        </article>
        <article className="surface-card stat-tile stat-tile-active">
          <span>进行中</span>
          <strong>{activeCount}</strong>
        </article>
        <article className="surface-card stat-tile stat-tile-success">
          <span>已完成</span>
          <strong>{completedCount}</strong>
        </article>
        <article className="surface-card stat-tile stat-tile-warning">
          <span>发布中</span>
          <strong>{publishingCount}</strong>
        </article>
        <article className="surface-card stat-tile stat-tile-danger">
          <span>失败</span>
          <strong>{failedCount}</strong>
        </article>
      </section>

      <section className="surface-card board-toolbar">
        <label className="field search-field">
          <span>搜索</span>
          <input
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="按标题、阶段或模型筛选"
            value={searchText}
          />
        </label>

        <div className="toolbar-actions">
          <div className="mode-tabs compact-tabs" role="tablist" aria-label="任务筛选">
            <button className={statusFilter === "all" ? "mode-tab active" : "mode-tab"} onClick={() => setStatusFilter("all")} type="button">
              全部
            </button>
            <button className={statusFilter === "active" ? "mode-tab active" : "mode-tab"} onClick={() => setStatusFilter("active")} type="button">
              进行中
            </button>
            <button className={statusFilter === "completed" ? "mode-tab active" : "mode-tab"} onClick={() => setStatusFilter("completed")} type="button">
              已完成
            </button>
            <button className={statusFilter === "failed" ? "mode-tab active" : "mode-tab"} onClick={() => setStatusFilter("failed")} type="button">
              失败
            </button>
          </div>

          <button className="ghost-button" onClick={() => loadJobs(true)} type="button">
            {loading ? "加载中…" : "刷新"}
          </button>
        </div>
      </section>

      <section className="task-card-list">
        {filteredJobs.map((job) => {
          const progress = getJobProgress(job);
          const deleteState = getDeleteState(job, deletingId);

          return (
            <article className="surface-card task-card" key={job.id}>
              <div className="task-card-media">
                <img
                  alt={job.image_asset.original_name}
                  className="task-card-cover"
                  loading="lazy"
                  src={toAbsoluteUrl(job.image_asset.url)}
                />
              </div>

              <div className="task-card-main">
                <div className="task-card-header">
                  <div>
                    <h3>{job.title}</h3>
                    <div className="task-card-meta">
                      <span>{getSourceLabel(job)}</span>
                      <span>{job.aspect_ratio}</span>
                      <span>{formatDurationLabel(job.target_duration_seconds)}</span>
                      <span>{formatRelativeLabel(job.updated_at)}</span>
                    </div>
                  </div>
                  <StatusPill status={job.status} />
                </div>

                <div className="task-progress-block">
                  <div className="task-progress-head">
                    <span>{progress.label}</span>
                    <span>{progress.eta}</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-bar" style={{ width: `${Math.max(8, progress.value * 100)}%` }} />
                  </div>
                </div>
              </div>

              <div className="task-card-side">
                <div className="task-publish-state">
                  <span>YouTube</span>
                  <strong>{getPublishLabel(job)}</strong>
                </div>

                <div className="task-card-actions">
                  <Link className="secondary-link" href={`/jobs/${job.id}`}>
                    详情
                  </Link>
                  <Link className="secondary-link" href={`/jobs/${job.id}/logs`}>
                    日志
                  </Link>
                  <button
                    className="ghost-button ghost-danger"
                    disabled={deleteState.disabled}
                    onClick={() => handleDelete(job)}
                    title={deleteState.title}
                    type="button"
                  >
                    {deleteState.label}
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {!loading && filteredJobs.length === 0 ? (
          <div className="surface-card empty-state-card">
            <strong>没有符合条件的任务</strong>
          </div>
        ) : null}
      </section>
    </div>
  );
}
