"use client";

import type React from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  deleteJob,
  getYouTubeAccounts,
  getYouTubeConnectUrl,
  requestYoutubePublish,
  retryJob,
  retryPublish,
  rerunFinalize,
  toAbsoluteUrl,
} from "@/lib/api";
import { getJobProgress } from "@/lib/progress";
import { formatDateTimeWithSeconds } from "@/lib/time";
import { formatDurationLabel } from "@/lib/ui-format";
import { JobDetail, YouTubeAccountsState } from "@/lib/types";
import { ConfirmActionDialog } from "@/components/ConfirmActionDialog";
import { StatusPill } from "@/components/StatusPill";

type JobInspectorProps = {
  job: JobDetail | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  showStandaloneLink?: boolean;
};

type DetailTab = "overview" | "assets" | "publish";
type ConfirmActionType = "retry_generation" | "rerun_finalize" | "retry_publish" | "delete";

function emptyAccountsState(): YouTubeAccountsState {
  return {
    oauth_configured: false,
    accounts: [],
  };
}

function sourceLabel(job: JobDetail) {
  return job.input_mode === "uploaded_video" ? "本地短片" : "图片生成";
}

function publicationStatusText(status: string | undefined) {
  if (!status) return "未发布";
  return (
    {
      idle: "未发布",
      queued: "等待发布",
      uploading: "上传中",
      processing: "YouTube 处理中",
      retry_requested: "等待重试",
      published: "已发布",
      failed: "发布失败",
    }[status] || status
  );
}

export function JobInspector({
  job,
  loading,
  onRefresh,
  showStandaloneLink = true,
}: JobInspectorProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [accountsState, setAccountsState] = useState<YouTubeAccountsState>(emptyAccountsState());
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [rerunningFinalize, setRerunningFinalize] = useState(false);
  const [retryingPublish, setRetryingPublish] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<number | "">("");
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeDescription, setYoutubeDescription] = useState("");
  const [youtubeTags, setYoutubeTags] = useState("lofi, 放松, 学习, 音乐");
  const [privacyStatus, setPrivacyStatus] = useState<"private" | "public" | "unlisted">("private");
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [pendingConfirmation, setPendingConfirmation] = useState<ConfirmActionType | null>(null);

  const connectUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return getYouTubeConnectUrl();
    }
    return getYouTubeConnectUrl(window.location.href);
  }, []);

  useEffect(() => {
    if (!job) return;
    setYoutubeTitle(job.youtube_publication?.title || job.title);
    setYoutubeDescription(job.youtube_publication?.description || "");
    setYoutubeTags((job.youtube_publication?.tags || ["lofi", "放松", "学习", "音乐"]).join(", "));
    setPrivacyStatus(job.youtube_publication?.privacy_status || "private");
    setSelectedAccountId(job.youtube_publication?.youtube_account_id || "");
  }, [job]);

  useEffect(() => {
    async function loadAccounts() {
      setYoutubeLoading(true);
      try {
        const nextState = await getYouTubeAccounts();
        setAccountsState(nextState);
        if (nextState.accounts.length && selectedAccountId === "") {
          const preferredId = job?.youtube_publication?.youtube_account_id || nextState.accounts[0]?.id;
          if (preferredId) {
            setSelectedAccountId(preferredId);
          }
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : "读取 YouTube 频道失败");
      } finally {
        setYoutubeLoading(false);
      }
    }

    loadAccounts().catch(() => undefined);
  }, [job?.id, job?.youtube_publication?.youtube_account_id, selectedAccountId]);

  if (loading && !job) {
    return (
      <div className="surface-card empty-state-card">
        <strong>正在读取任务…</strong>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="surface-card empty-state-card">
        <strong>没有找到任务</strong>
      </div>
    );
  }

  const currentJob = job;
  const publication = currentJob.youtube_publication;
  const progress = getJobProgress(currentJob);
  const previewAsset =
    currentJob.final_video_asset ||
    currentJob.source_video_asset ||
    currentJob.clip_asset ||
    currentJob.image_asset;

  const publishLocked =
    !currentJob.actions.publish_to_youtube ||
    publishing ||
    publication?.status === "queued" ||
    publication?.status === "uploading" ||
    publication?.status === "processing" ||
    publication?.status === "retry_requested" ||
    publication?.status === "published";

  function buildDialogState() {
    if (!pendingConfirmation) return null;

    if (pendingConfirmation === "delete") {
      return {
        title: `删除任务「${currentJob.title}」`,
        description: "删除后会同时移除任务记录、关联生成文件和可清理素材，这个动作不能撤销。",
        confirmLabel: "确认删除",
        tone: "danger" as const,
        details: [
          "日志记录和任务详情页会一起消失。",
          "如果之后还要复盘或对比版本，请先下载成片。",
        ],
      };
    }

    if (pendingConfirmation === "retry_publish") {
      return {
        title: `重试发布「${currentJob.title}」`,
        description: "系统会直接复用现有成片重新进入 YouTube 发布队列，不会重新生成视频。",
        confirmLabel: "确认重试发布",
        tone: "default" as const,
        details: [
          "失败的上传状态会被清空并重新排队。",
          "不会影响当前任务已有的本地成片文件。",
        ],
      };
    }

    if (pendingConfirmation === "rerun_finalize") {
      return {
        title: `重建成片「${currentJob.title}」`,
        description: "系统会复用已生成的音频与短片片段，重新执行最终长视频合成。",
        confirmLabel: "确认重建成片",
        tone: "default" as const,
        details: [
          "新的成片会覆盖当前最终输出。",
          "合成长视频通常耗时较长，请确认当前没有依赖旧成片的后续操作。",
        ],
      };
    }

    return {
      title: `恢复任务「${currentJob.title}」`,
      description: "系统会从可复用的阶段继续执行生成流程，而不是直接从头开始。",
      confirmLabel: "确认恢复任务",
      tone: "default" as const,
      details: [
        "已完成的中间产物会优先复用。",
        "恢复后任务状态会重新进入处理中。",
      ],
    };
  }

  const dialogState = buildDialogState();

  async function handleRetryGeneration() {
    setRetrying(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await retryJob(currentJob.id);
      setStatusMessage(response.message);
      await onRefresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "恢复任务失败");
    } finally {
      setRetrying(false);
    }
  }

  async function handleRerunFinalize() {
    setRerunningFinalize(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await rerunFinalize(currentJob.id);
      setStatusMessage(response.message);
      await onRefresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "重建成片失败");
    } finally {
      setRerunningFinalize(false);
    }
  }

  async function handleRetryPublish() {
    setRetryingPublish(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await retryPublish(currentJob.id);
      setStatusMessage(response.message);
      await onRefresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "重试发布失败");
    } finally {
      setRetryingPublish(false);
    }
  }

  async function handleDelete() {
    if (!currentJob.actions.delete) return;
    setDeleting(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      await deleteJob(currentJob.id);
      router.push("/jobs");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "删除任务失败");
      setDeleting(false);
    }
  }

  async function handleConfirmedAction() {
    if (!pendingConfirmation) return;

    if (pendingConfirmation === "delete") {
      await handleDelete();
      setPendingConfirmation(null);
      return;
    }

    if (pendingConfirmation === "retry_generation") {
      await handleRetryGeneration();
      setPendingConfirmation(null);
      return;
    }

    if (pendingConfirmation === "rerun_finalize") {
      await handleRerunFinalize();
      setPendingConfirmation(null);
      return;
    }

    await handleRetryPublish();
    setPendingConfirmation(null);
  }

  async function handlePublish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentJob.final_video_asset) {
      setErrorMessage("视频尚未完成，暂时不能发布。");
      return;
    }
    if (!selectedAccountId) {
      setErrorMessage("请选择要发布的频道。");
      return;
    }

    setPublishing(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await requestYoutubePublish(currentJob.id, {
        youtube_account_id: Number(selectedAccountId),
        title: youtubeTitle.trim(),
        description: youtubeDescription.trim(),
        tags: youtubeTags
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean),
        privacy_status: privacyStatus,
      });
      setStatusMessage(response.message || "已加入发布队列。");
      await onRefresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "提交发布失败");
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="detail-page">
      <ConfirmActionDialog
        busy={
          pendingConfirmation === "delete"
            ? deleting
            : pendingConfirmation === "retry_generation"
              ? retrying
              : pendingConfirmation === "rerun_finalize"
                ? rerunningFinalize
                : retryingPublish
        }
        confirmLabel={dialogState?.confirmLabel || "确认"}
        description={dialogState?.description || ""}
        details={dialogState?.details || []}
        onCancel={() => {
          if (!deleting && !retrying && !rerunningFinalize && !retryingPublish) {
            setPendingConfirmation(null);
          }
        }}
        onConfirm={() => handleConfirmedAction().catch(() => undefined)}
        open={Boolean(pendingConfirmation && dialogState)}
        title={dialogState?.title || ""}
        tone={dialogState?.tone || "default"}
      />

      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {statusMessage ? <div className="banner-success">{statusMessage}</div> : null}

      <section className="surface-card detail-hero">
        <div className="detail-hero-media">
          {previewAsset.asset_type === "video" ? (
            <video className="detail-media" controls preload="metadata" src={toAbsoluteUrl(previewAsset.url)} />
          ) : (
            <img
              alt={previewAsset.original_name}
              className="detail-media"
              loading="lazy"
              src={toAbsoluteUrl(previewAsset.url)}
            />
          )}
        </div>

        <div className="detail-hero-copy">
          <div className="detail-title-row">
            <div>
              <span className="section-kicker">任务详情</span>
              <h2>{currentJob.title}</h2>
            </div>
            <div className="task-card-pill-group">
              <StatusPill status={currentJob.state.run_status} />
              {currentJob.state.publish_status !== "idle" ? <StatusPill status={currentJob.state.publish_status} /> : null}
            </div>
          </div>

          <div className="detail-mini-meta">
            <span>{sourceLabel(currentJob)}</span>
            <span>{currentJob.aspect_ratio}</span>
            <span>{formatDurationLabel(currentJob.target_duration_seconds)}</span>
            <span>{formatDateTimeWithSeconds(currentJob.updated_at)}</span>
          </div>

          <div className="detail-state-grid">
            <article className="detail-info-card">
              <span>任务流程</span>
              <strong>{currentJob.state.run_step}</strong>
              <p>{currentJob.state.run_label}</p>
            </article>
            <article className="detail-info-card">
              <span>发布状态</span>
              <strong>{currentJob.state.publish_label}</strong>
              <p>{publication?.youtube_account_title || "尚未选择频道"}</p>
            </article>
            <article className="detail-info-card">
              <span>当前输出</span>
              <strong>{currentJob.state.has_output ? "成片已就绪" : "等待成片"}</strong>
              <p>{formatDurationLabel(currentJob.target_duration_seconds)}</p>
            </article>
          </div>

          <div className="task-progress-block detail-progress-block">
            <div className="task-progress-head">
              <span>{progress.label}</span>
              <span>{progress.eta}</span>
            </div>
            <div className="progress-track">
              <div className="progress-bar" style={{ width: `${Math.max(8, progress.value * 100)}%` }} />
            </div>
          </div>

          {currentJob.state.latest_error ? <div className="task-inline-error">{currentJob.state.latest_error}</div> : null}

          <div className="detail-action-row">
            {currentJob.final_video_asset ? (
              <a className="primary-button" href={toAbsoluteUrl(currentJob.final_video_asset.download_url)}>
                下载成片
              </a>
            ) : (
              <button className="primary-button" disabled type="button">
                等待成片完成
              </button>
            )}

            <button className="ghost-button" onClick={() => onRefresh()} type="button">
              刷新任务
            </button>

            <Link className="secondary-link" href={`/jobs/${currentJob.id}/logs`}>
              查看日志
            </Link>

            {showStandaloneLink ? (
              <Link className="secondary-link" href={`/jobs/${currentJob.id}`}>
                打开详情页
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <section className="detail-tabs-shell">
        <div className="mode-tabs detail-tabs" role="tablist" aria-label="任务详情选项卡">
          <button className={activeTab === "overview" ? "mode-tab active" : "mode-tab"} onClick={() => setActiveTab("overview")} type="button">
            概览
          </button>
          <button className={activeTab === "assets" ? "mode-tab active" : "mode-tab"} onClick={() => setActiveTab("assets")} type="button">
            素材
          </button>
          <button className={activeTab === "publish" ? "mode-tab active" : "mode-tab"} onClick={() => setActiveTab("publish")} type="button">
            发布
          </button>
        </div>

        {activeTab === "overview" ? (
          <div className="detail-tab-grid">
            <section className="surface-card detail-panel">
              <div className="section-heading compact-heading">
                <div>
                  <span className="section-kicker">恢复操作</span>
                  <h2>恢复与维护</h2>
                </div>
              </div>

              <div className="stack-actions">
                <button
                  className="ghost-button full-width-button"
                  disabled={!currentJob.actions.retry_generation || retrying}
                  onClick={() => setPendingConfirmation("retry_generation")}
                  type="button"
                >
                  {retrying ? "恢复中…" : currentJob.actions.retry_generation ? "恢复任务" : "当前无需恢复任务"}
                </button>

                <button
                  className="ghost-button full-width-button"
                  disabled={!currentJob.actions.rerun_finalize || rerunningFinalize}
                  onClick={() => setPendingConfirmation("rerun_finalize")}
                  type="button"
                >
                  {rerunningFinalize ? "重建中…" : currentJob.actions.rerun_finalize ? "重建最终成片" : "当前不可重建成片"}
                </button>

                <button
                  className="ghost-button full-width-button"
                  disabled={!currentJob.actions.retry_publish || retryingPublish}
                  onClick={() => setPendingConfirmation("retry_publish")}
                  type="button"
                >
                  {retryingPublish ? "重排中…" : currentJob.actions.retry_publish ? "重试发布" : "当前无需重试发布"}
                </button>

                <button
                  className="ghost-button ghost-danger full-width-button"
                  disabled={!currentJob.actions.delete || deleting}
                  onClick={() => setPendingConfirmation("delete")}
                  title={currentJob.actions.delete ? "删除任务" : "处理中或发布中的任务不能删除"}
                  type="button"
                >
                  {deleting ? "删除中…" : currentJob.actions.delete ? "删除任务" : "暂时不能删除"}
                </button>
              </div>
            </section>

            <section className="surface-card detail-panel">
              <div className="section-heading compact-heading">
                <div>
                  <span className="section-kicker">任务信息</span>
                  <h2>生成参数</h2>
                </div>
              </div>

              <div className="detail-kv-grid">
                <div className="detail-kv">
                  <span>模型</span>
                  <strong>{currentJob.video_model_key}</strong>
                </div>
                <div className="detail-kv">
                  <span>音频循环</span>
                  <strong>{currentJob.audio_loop_count} 次</strong>
                </div>
                <div className="detail-kv">
                  <span>短片时长</span>
                  <strong>{formatDurationLabel(currentJob.clip_duration_seconds)}</strong>
                </div>
                <div className="detail-kv">
                  <span>最终时长</span>
                  <strong>{formatDurationLabel(currentJob.target_duration_seconds)}</strong>
                </div>
              </div>

              {currentJob.prompt ? (
                <div className="detail-text-block">
                  <span>提示词</span>
                  <p>{currentJob.prompt}</p>
                </div>
              ) : null}
            </section>
          </div>
        ) : null}

        {activeTab === "assets" ? (
          <section className="surface-card detail-panel">
            <div className="section-heading compact-heading">
              <div>
                <span className="section-kicker">素材列表</span>
                <h2>输入与输出文件</h2>
              </div>
            </div>

            <div className="detail-asset-grid">
              <article className="detail-asset-tile">
                <span>主画面</span>
                <strong>{currentJob.image_asset.original_name}</strong>
              </article>
              {currentJob.source_video_asset ? (
                <article className="detail-asset-tile">
                  <span>源短片</span>
                  <strong>{currentJob.source_video_asset.original_name}</strong>
                </article>
              ) : null}
              {currentJob.soundtrack_asset ? (
                <article className="detail-asset-tile">
                  <span>拼接音频</span>
                  <strong>{currentJob.soundtrack_asset.original_name}</strong>
                </article>
              ) : null}
              {currentJob.clip_asset ? (
                <article className="detail-asset-tile">
                  <span>循环短片</span>
                  <strong>{currentJob.clip_asset.original_name}</strong>
                </article>
              ) : null}
              {currentJob.final_video_asset ? (
                <article className="detail-asset-tile">
                  <span>最终成片</span>
                  <strong>{currentJob.final_video_asset.original_name}</strong>
                </article>
              ) : null}
            </div>

            <div className="audio-track-list">
              {currentJob.audio_assets.map((asset, index) => (
                <div className="audio-track-row" key={asset.id}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <strong>{asset.original_name}</strong>
                  <small>{formatDurationLabel(asset.duration_seconds)}</small>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {activeTab === "publish" ? (
          <section className="surface-card detail-panel">
            <div className="section-heading">
              <div>
                <span className="section-kicker">YouTube</span>
                <h2>发布设置</h2>
              </div>
            </div>

            {publication?.status === "published" ? (
              <div className="banner-success">
                已发布到 {publication.youtube_account_title || "YouTube"}。
                {publication.youtube_video_url ? (
                  <>
                    {" "}
                    <a href={publication.youtube_video_url} rel="noreferrer" target="_blank">
                      打开视频
                    </a>
                  </>
                ) : null}
              </div>
            ) : null}

            {publication?.status === "failed" && publication.error_message ? (
              <div className="error-block">{publication.error_message}</div>
            ) : null}

            {publication?.status === "retry_requested" ? (
              <div className="banner-success">
                上传中断，系统正在自动重试。{publication.attempt_count ? ` 已尝试 ${publication.attempt_count} 次。` : ""}
              </div>
            ) : null}

            {publication?.status === "processing" ? (
              <div className="banner-success">视频已经上传完成，正在等待 YouTube 处理。</div>
            ) : null}

            <div className="detail-kv-grid publish-status-grid">
              <div className="detail-kv">
                <span>当前发布状态</span>
                <strong>{publicationStatusText(currentJob.state.publish_status)}</strong>
              </div>
              <div className="detail-kv">
                <span>目标频道</span>
                <strong>{publication?.youtube_account_title || "尚未选择频道"}</strong>
              </div>
              <div className="detail-kv">
                <span>连接状态</span>
                <strong>{youtubeLoading ? "加载中" : accountsState.accounts.length ? "可发布" : "未连接"}</strong>
              </div>
              <div className="detail-kv">
                <span>公开视频</span>
                <strong>{publication?.youtube_video_url ? "已生成链接" : "尚未生成"}</strong>
              </div>
            </div>

            <form className="publish-form" onSubmit={handlePublish}>
              <div className="field-grid two-column-grid">
                <label className="field">
                  <span>频道</span>
                  <select
                    disabled={!accountsState.accounts.length || publishLocked}
                    onChange={(event) => setSelectedAccountId(event.target.value ? Number(event.target.value) : "")}
                    value={selectedAccountId}
                  >
                    <option value="">请选择频道</option>
                    {accountsState.accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.channel_title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>可见范围</span>
                  <select
                    disabled={publishLocked}
                    onChange={(event) => setPrivacyStatus(event.target.value as "private" | "public" | "unlisted")}
                    value={privacyStatus}
                  >
                    <option value="private">私密</option>
                    <option value="unlisted">不公开</option>
                    <option value="public">公开</option>
                  </select>
                </label>
              </div>

              <label className="field">
                <span>标题</span>
                <input
                  disabled={publishLocked}
                  onChange={(event) => setYoutubeTitle(event.target.value)}
                  placeholder="输入 YouTube 标题"
                  value={youtubeTitle}
                />
              </label>

              <label className="field">
                <span>描述</span>
                <textarea
                  disabled={publishLocked}
                  onChange={(event) => setYoutubeDescription(event.target.value)}
                  placeholder="输入 YouTube 描述"
                  rows={5}
                  value={youtubeDescription}
                />
              </label>

              <label className="field">
                <span>标签</span>
                <input
                  disabled={publishLocked}
                  onChange={(event) => setYoutubeTags(event.target.value)}
                  placeholder="用逗号分隔多个标签"
                  value={youtubeTags}
                />
              </label>

              <div className="publish-actions">
                <button className="primary-button" disabled={publishLocked} type="submit">
                  {publishing
                    ? "提交中…"
                    : publication?.status === "published"
                      ? "已发布"
                      : publication?.status === "queued" || publication?.status === "uploading" || publication?.status === "processing"
                        ? "发布中"
                        : "发布到 YouTube"}
                </button>

                {!accountsState.accounts.length ? (
                  <a className="secondary-link" href={connectUrl}>
                    添加 YouTube 账号
                  </a>
                ) : null}
              </div>
            </form>
          </section>
        ) : null}
      </section>
    </div>
  );
}
