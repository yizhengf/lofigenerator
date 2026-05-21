"use client";

import Link from "next/link";
import { startTransition, useDeferredValue, useEffect, useMemo, useState } from "react";

import { deleteJob, getJob, getJobs, retryJob, retryPublish, rerunFinalize, toAbsoluteUrl } from "@/lib/api";
import { getJobProgress } from "@/lib/progress";
import { formatRelativeLabel } from "@/lib/time";
import { formatDurationLabel } from "@/lib/ui-format";
import { Job, JobDetail } from "@/lib/types";
import { ConfirmActionDialog } from "@/components/ConfirmActionDialog";
import { JobInspector } from "@/components/JobInspector";
import { StatusPill } from "@/components/StatusPill";

type StatusFilter = "all" | "active" | "completed" | "failed";
type ConfirmActionType = "retry_generation" | "rerun_finalize" | "retry_publish" | "delete";

type PendingConfirmation = {
  job: Job;
  action: ConfirmActionType;
} | null;

function getSourceLabel(job: Job) {
  return job.input_mode === "uploaded_video" ? "本地短片" : "图片生成";
}

function getDeleteState(job: Job, deletingId: number | null) {
  if (deletingId === job.id) {
    return { disabled: true, label: "删除中…", title: "正在删除任务" };
  }
  if (!job.actions.delete) {
    return { disabled: true, label: "暂不可删", title: "处理中或发布中的任务暂时不能删除" };
  }
  return { disabled: false, label: "删除", title: "删除任务" };
}

function getPrimaryAction(job: Job) {
  if (job.actions.retry_publish) {
    return { key: "retry_publish" as const, label: "重试发布" as const };
  }
  if (job.actions.rerun_finalize) {
    return { key: "rerun_finalize" as const, label: "重建成片" as const };
  }
  if (job.actions.retry_generation) {
    return { key: "retry_generation" as const, label: "恢复任务" as const };
  }
  return null;
}

async function runPrimaryAction(job: Job) {
  const action = getPrimaryAction(job);
  if (!action) return;
  if (action.key === "retry_publish") {
    return retryPublish(job.id);
  }
  if (action.key === "rerun_finalize") {
    return rerunFinalize(job.id);
  }
  return retryJob(job.id);
}

export function JobsBoard() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actioningId, setActioningId] = useState<number | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation>(null);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobDetail | null>(null);
  const [selectedJobLoading, setSelectedJobLoading] = useState(false);
  const [selectedJobError, setSelectedJobError] = useState("");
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

  async function loadSelectedJob(jobId: number, showLoading = true) {
    if (showLoading) {
      setSelectedJobLoading(true);
    }
    try {
      const detail = await getJob(jobId);
      setSelectedJob(detail);
      setSelectedJobError("");
    } catch (error) {
      setSelectedJobError(error instanceof Error ? error.message : "读取任务详情失败");
    } finally {
      if (showLoading) {
        setSelectedJobLoading(false);
      }
    }
  }

  useEffect(() => {
    loadJobs(true).catch(() => undefined);
  }, []);

  const hasActiveJobs = jobs.some((job) => job.state.is_active);

  useEffect(() => {
    if (!hasActiveJobs) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      loadJobs().catch(() => undefined);
      if (selectedJobId) {
        loadSelectedJob(selectedJobId, false).catch(() => undefined);
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [hasActiveJobs, selectedJobId]);

  function openJobDrawer(jobId: number) {
    setSelectedJobId(jobId);
    loadSelectedJob(jobId, true).catch(() => undefined);
  }

  function closeJobDrawer() {
    setSelectedJobId(null);
    setSelectedJob(null);
    setSelectedJobError("");
  }

  const normalizedQuery = deferredSearchText.trim().toLowerCase();
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const matchesFilter =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
            ? job.state.is_active
            : job.state.run_status === statusFilter;

      const matchesQuery =
        normalizedQuery.length === 0
          ? true
          : `${job.title} ${job.state.run_step} ${job.state.publish_label} ${job.video_model_key} ${job.aspect_ratio}`
              .toLowerCase()
              .includes(normalizedQuery);

      return matchesFilter && matchesQuery;
    });
  }, [jobs, normalizedQuery, statusFilter]);

  const activeCount = jobs.filter((job) => job.state.is_active).length;
  const completedCount = jobs.filter((job) => job.state.run_status === "completed").length;
  const failedCount = jobs.filter((job) => job.state.run_status === "failed" || job.state.publish_status === "failed").length;
  const publishingCount = jobs.filter((job) =>
    ["queued", "uploading", "processing", "retry_requested"].includes(job.state.publish_status)
  ).length;

  async function handleDelete(job: Job) {
    setDeletingId(job.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      await deleteJob(job.id);
      setStatusMessage(`已删除任务：${job.title}`);
      await loadJobs();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "删除任务失败");
    } finally {
      setDeletingId(null);
    }
  }

  async function handlePrimaryAction(job: Job) {
    const action = getPrimaryAction(job);
    if (!action) return;
    setActioningId(job.id);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await runPrimaryAction(job);
      if (response?.message) {
        setStatusMessage(response.message);
      }
      await loadJobs();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : `${action.label}失败`);
    } finally {
      setActioningId(null);
    }
  }

  async function handleDrawerRefresh() {
    if (!selectedJobId) return;
    await loadJobs();
    await loadSelectedJob(selectedJobId, true);
  }

  function buildDialogState() {
    if (!pendingConfirmation) return null;
    const { job, action } = pendingConfirmation;

    if (action === "delete") {
      return {
        title: `删除任务「${job.title}」`,
        description: "删除后将同时移除任务记录、关联生成文件和可清理的本地素材，这个动作不能撤销。",
        confirmLabel: "确认删除",
        tone: "danger" as const,
        details: [
          "任务详情页与日志记录将一并移除。",
          "如果这个任务之后还要复盘，请先下载成片或保存链接。",
        ],
      };
    }

    if (action === "retry_publish") {
      return {
        title: `重试发布「${job.title}」`,
        description: "系统会复用现有成片重新进入 YouTube 发布队列，不会重新生成视频内容。",
        confirmLabel: "确认重试发布",
        tone: "default" as const,
        details: [
          "将清空这次失败的上传状态并重新排队。",
          "已生成的视频文件会保留，不会影响本地成片。",
        ],
      };
    }

    if (action === "rerun_finalize") {
      return {
        title: `重建成片「${job.title}」`,
        description: "系统会复用现有音频与短片片段，重新执行最终长视频合成。这个过程可能持续较久。",
        confirmLabel: "确认重建成片",
        tone: "default" as const,
        details: [
          "现有最终成片会被替换为新的输出版本。",
          "如果你已经拿旧版成片去发布或分发，建议先确认是否真的要覆盖。",
        ],
      };
    }

    return {
      title: `恢复任务「${job.title}」`,
      description: "系统会从可复用阶段继续执行生成流程，尽量避免从头再跑。",
      confirmLabel: "确认恢复任务",
      tone: "default" as const,
      details: [
        "已完成的中间产物会优先复用。",
        "恢复后任务状态会重新进入处理中。",
      ],
    };
  }

  const dialogState = buildDialogState();

  async function handleConfirmedAction() {
    if (!pendingConfirmation) return;
    const { job, action } = pendingConfirmation;

    if (action === "delete") {
      await handleDelete(job);
      setPendingConfirmation(null);
      return;
    }

    await handlePrimaryAction(job);
    setPendingConfirmation(null);
  }

  return (
    <div className="board-layout">
      <ConfirmActionDialog
        busy={
          pendingConfirmation?.action === "delete"
            ? deletingId === pendingConfirmation.job.id
            : actioningId === pendingConfirmation?.job.id
        }
        confirmLabel={dialogState?.confirmLabel || "确认"}
        description={dialogState?.description || ""}
        details={dialogState?.details || []}
        onCancel={() => {
          if (!deletingId && !actioningId) setPendingConfirmation(null);
        }}
        onConfirm={() => handleConfirmedAction().catch(() => undefined)}
        open={Boolean(pendingConfirmation && dialogState)}
        title={dialogState?.title || ""}
        tone={dialogState?.tone || "default"}
      />

      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {statusMessage ? <div className="banner-success">{statusMessage}</div> : null}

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
          <span>待处理</span>
          <strong>{failedCount}</strong>
        </article>
      </section>

      <section className="surface-card board-toolbar">
        <label className="field search-field">
          <span>搜索任务</span>
          <input
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="按标题、阶段、发布状态筛选"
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
              待处理
            </button>
          </div>

          <button className="ghost-button" onClick={() => loadJobs(true)} type="button">
            {loading ? "加载中…" : "刷新"}
          </button>
        </div>
      </section>

      {filteredJobs.length ? (
        <section className="surface-card jobs-table-card">
          <div className="jobs-table-wrap">
            <table className="jobs-table">
              <thead>
                <tr>
                  <th>任务</th>
                  <th>模式</th>
                  <th>运行状态</th>
                  <th>发布状态</th>
                  <th>进度</th>
                  <th>更新时间</th>
                  <th aria-label="操作" />
                </tr>
              </thead>
              <tbody>
                {filteredJobs.map((job) => {
                  const progress = getJobProgress(job);
                  const deleteState = getDeleteState(job, deletingId);
                  const primaryAction = getPrimaryAction(job);

                  return (
                    <tr
                      className={selectedJobId === job.id ? "jobs-table-row active" : "jobs-table-row"}
                      key={job.id}
                      onClick={() => openJobDrawer(job.id)}
                    >
                      <td>
                        <div className="jobs-job-cell">
                          <img
                            alt={job.image_asset.original_name}
                            className="jobs-job-thumb"
                            loading="lazy"
                            src={toAbsoluteUrl(job.image_asset.url)}
                          />
                          <div className="jobs-job-copy">
                            <strong>{job.title}</strong>
                            <span>
                              {job.aspect_ratio} · {formatDurationLabel(job.target_duration_seconds)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="jobs-mode-tag">{getSourceLabel(job)}</span>
                      </td>
                      <td>
                        <div className="jobs-status-stack">
                          <StatusPill status={job.state.run_status} />
                          <span>{job.state.run_step}</span>
                        </div>
                      </td>
                      <td>
                        {job.state.publish_status !== "idle" ? (
                          <div className="jobs-status-stack">
                            <StatusPill status={job.state.publish_status} />
                            <span>{job.state.publish_label}</span>
                          </div>
                        ) : (
                          <span className="jobs-muted">未发布</span>
                        )}
                      </td>
                      <td className="jobs-progress-cell">
                        <div className="jobs-inline-progress">
                          <div className="progress-track">
                            <div className="progress-bar" style={{ width: `${Math.max(8, progress.value * 100)}%` }} />
                          </div>
                          <span>{progress.label}</span>
                        </div>
                      </td>
                      <td>
                        <span className="jobs-mono">{formatRelativeLabel(job.updated_at)}</span>
                      </td>
                      <td>
                        <div className="jobs-row-actions" onClick={(event) => event.stopPropagation()}>
                          {primaryAction ? (
                            <button
                              className="jobs-icon-button"
                              disabled={actioningId === job.id}
                              onClick={() =>
                                setPendingConfirmation({
                                  job,
                                  action: primaryAction.key,
                                })
                              }
                              title={primaryAction.label}
                              type="button"
                            >
                              ↺
                            </button>
                          ) : null}
                          <Link className="jobs-icon-button" href={`/jobs/${job.id}`} title="打开详情">
                            →
                          </Link>
                          <Link className="jobs-icon-button" href={`/jobs/${job.id}/logs`} title="查看日志">
                            ≡
                          </Link>
                          <button
                            className="jobs-icon-button danger"
                            disabled={deleteState.disabled}
                            onClick={() =>
                              setPendingConfirmation({
                                job,
                                action: "delete",
                              })
                            }
                            title={deleteState.title}
                            type="button"
                          >
                            ×
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {!loading && filteredJobs.length === 0 ? (
        <section className="surface-card empty-state-card jobs-empty-state">
          <span className="empty-icon">＋</span>
          <strong>没有符合条件的任务</strong>
          <p>调整筛选条件，或新建一个 LoFi 视频任务。</p>
          <Link className="primary-button inline-action" href="/create?theme=lofi">
            新建任务
          </Link>
        </section>
      ) : null}

      <div className={selectedJobId ? "jobs-drawer-shell open" : "jobs-drawer-shell"} onClick={closeJobDrawer}>
        <aside className="jobs-drawer" onClick={(event) => event.stopPropagation()}>
          <div className="jobs-drawer-head">
            <div>
              <span className="section-kicker">任务详情</span>
              <h2>{selectedJob?.title || "读取中"}</h2>
            </div>
            <button className="jobs-drawer-close" onClick={closeJobDrawer} type="button">
              关闭
            </button>
          </div>

          {selectedJobError ? <div className="banner-error">{selectedJobError}</div> : null}
          <div className="jobs-drawer-body">
            <JobInspector
              job={selectedJob}
              loading={selectedJobLoading}
              onRefresh={handleDrawerRefresh}
              showStandaloneLink={true}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
