"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  deleteJob,
  getYouTubeAccounts,
  getYouTubeConnectUrl,
  requestYoutubePublish,
  retryJob,
  toAbsoluteUrl,
} from "@/lib/api";
import { formatDateTimeWithSeconds } from "@/lib/time";
import { formatDurationLabel } from "@/lib/ui-format";
import { JobDetail, YouTubeAccountsState } from "@/lib/types";

type JobInspectorProps = {
  job: JobDetail | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  showStandaloneLink?: boolean;
};

function emptyAccountsState(): YouTubeAccountsState {
  return {
    oauth_configured: false,
    accounts: [],
  };
}

function sourceLabel(job: JobDetail) {
  return job.input_mode === "uploaded_video" ? "本地短片" : "图片生成";
}

function canDeleteJob(job: JobDetail) {
  const publicationStatus = job.youtube_publication?.status || "";
  if (["queued", "uploading", "processing", "retry_requested"].includes(publicationStatus)) {
    return false;
  }
  return ["completed", "failed"].includes(job.status);
}

export function JobInspector({
  job,
  loading,
  onRefresh,
  showStandaloneLink = true,
}: JobInspectorProps) {
  const router = useRouter();
  const [accountsState, setAccountsState] = useState<YouTubeAccountsState>(emptyAccountsState());
  const [youtubeLoading, setYoutubeLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<number | "">("");
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeDescription, setYoutubeDescription] = useState("");
  const [youtubeTags, setYoutubeTags] = useState("lofi, 放松, 学习, 音乐");
  const [privacyStatus, setPrivacyStatus] = useState<"private" | "public" | "unlisted">("private");
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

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
  }, [job?.id, job?.youtube_publication?.youtube_account_id]);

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
  const publishLocked =
    !currentJob.final_video_asset ||
    publishing ||
    publication?.status === "queued" ||
    publication?.status === "uploading" ||
    publication?.status === "processing" ||
    publication?.status === "retry_requested" ||
    publication?.status === "published";
  const canRetry = currentJob.status === "failed";
  const previewAsset =
    currentJob.final_video_asset ||
    currentJob.source_video_asset ||
    currentJob.clip_asset ||
    currentJob.image_asset;
  const allowDelete = canDeleteJob(currentJob);

  async function handleRetry() {
    setRetrying(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const response = await retryJob(currentJob.id);
      setStatusMessage(response.message);
      await onRefresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "重新执行失败");
    } finally {
      setRetrying(false);
    }
  }

  async function handleDelete() {
    if (!allowDelete) return;
    if (!window.confirm(`确认删除任务“${currentJob.title}”吗？`)) return;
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
      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {statusMessage ? <div className="banner-success">{statusMessage}</div> : null}

      <div className="detail-workspace">
        <section className="surface-card detail-stage">
          <div className="detail-stage-media">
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

          <div className="detail-summary">
            <div className="detail-title-row">
              <div>
                <span className="section-kicker">输出结果</span>
                <h2>{currentJob.title}</h2>
              </div>
              <div className="detail-mini-meta">
                <span>{sourceLabel(currentJob)}</span>
                <span>{currentJob.aspect_ratio}</span>
                <span>{formatDurationLabel(currentJob.target_duration_seconds)}</span>
                <span>{formatDateTimeWithSeconds(currentJob.updated_at)}</span>
              </div>
            </div>

            <div className="surface-subgrid">
              <article className="detail-info-card">
                <span>音频素材</span>
                <strong>{currentJob.audio_assets.length} 段</strong>
                <p>{currentJob.audio_loop_count} 次循环</p>
              </article>
              <article className="detail-info-card">
                <span>短片片段</span>
                <strong>{formatDurationLabel(currentJob.clip_duration_seconds)}</strong>
                <p>{currentJob.video_model_key || "本地短片"}</p>
              </article>
              <article className="detail-info-card">
                <span>YouTube</span>
                <strong>{publication ? publication.youtube_account_title || "已绑定频道" : "未发布"}</strong>
                <p>
                  {publication
                    ? {
                        queued: "等待发布",
                        uploading: "上传中",
                        processing: "YouTube 处理中",
                        retry_requested: "自动重试中",
                        published: "已发布",
                        failed: "发布失败",
                      }[publication.status] || publication.status
                    : "可手动发布"}
                </p>
              </article>
            </div>
          </div>
        </section>

        <aside className="detail-sidebar">
          <section className="surface-card detail-actions-card">
            <div className="section-heading compact-heading">
              <div>
                <span className="section-kicker">操作</span>
                <h2>快捷入口</h2>
              </div>
            </div>

            <div className="stack-actions">
              {currentJob.final_video_asset ? (
                <a className="primary-button full-width-button" href={toAbsoluteUrl(currentJob.final_video_asset.download_url)}>
                  下载视频
                </a>
              ) : (
                <button className="primary-button full-width-button" disabled type="button">
                  等待生成完成
                </button>
              )}

              <button className="ghost-button full-width-button" onClick={() => onRefresh()} type="button">
                刷新任务
              </button>

              <Link className="secondary-link full-width-link" href={`/jobs/${currentJob.id}/logs`}>
                查看日志
              </Link>

              {showStandaloneLink ? (
                <Link className="secondary-link full-width-link" href={`/jobs/${currentJob.id}`}>
                  打开详情页
                </Link>
              ) : null}

              {canRetry ? (
                <button className="ghost-button full-width-button" disabled={retrying} onClick={handleRetry} type="button">
                  {retrying ? "重新执行中…" : "重新执行"}
                </button>
              ) : null}

              <button
                className="ghost-button ghost-danger full-width-button"
                disabled={!allowDelete || deleting}
                onClick={handleDelete}
                title={allowDelete ? "删除任务" : "处理中或发布中的任务不能删除"}
                type="button"
              >
                {deleting ? "删除中…" : allowDelete ? "删除任务" : "暂时不能删除"}
              </button>
            </div>
          </section>

          <section className="surface-card detail-assets-card">
            <div className="section-heading compact-heading">
              <div>
                <span className="section-kicker">素材</span>
                <h2>任务素材</h2>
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
        </aside>
      </div>

      <section className="surface-card publish-panel">
        <div className="section-heading">
          <div>
            <span className="section-kicker">发布</span>
            <h2>YouTube 发布</h2>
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
            <input disabled={publishLocked} onChange={(event) => setYoutubeTitle(event.target.value)} value={youtubeTitle} />
          </label>

          <label className="field">
            <span>描述</span>
            <textarea
              disabled={publishLocked}
              onChange={(event) => setYoutubeDescription(event.target.value)}
              rows={5}
              value={youtubeDescription}
            />
          </label>

          <label className="field">
            <span>标签</span>
            <input disabled={publishLocked} onChange={(event) => setYoutubeTags(event.target.value)} value={youtubeTags} />
          </label>

          <div className="publish-actions">
            {accountsState.oauth_configured ? (
              <a className="secondary-link" href={connectUrl}>
                添加账号
              </a>
            ) : (
              <button className="ghost-button" disabled type="button">
                未配置 OAuth
              </button>
            )}

            <button className="primary-button" disabled={publishLocked || youtubeLoading} type="submit">
              {publication?.status === "queued"
                ? "发布排队中"
                : publication?.status === "uploading"
                  ? "上传中"
                  : publication?.status === "processing"
                    ? "YouTube 处理中"
                  : publication?.status === "retry_requested"
                    ? "自动重试中"
                    : publication?.status === "published"
                      ? "已发布"
                      : publishing
                        ? "提交中…"
                        : "发布到 YouTube"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
