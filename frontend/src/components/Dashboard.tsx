"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import {
  createJob,
  getVideoModels,
  toAbsoluteUrl,
  uploadAudio,
  uploadImage,
  uploadVideo,
} from "@/lib/api";
import { formatDurationLabel, formatUsdLabel } from "@/lib/ui-format";
import { Asset, VideoModel } from "@/lib/types";

type SourceMode = "image_to_video" | "uploaded_video";

type DashboardProps = {
  initialTheme?: string;
};

const THEME_PRESETS: Record<
  string,
  {
    label: string;
    title: string;
    prompt: string;
  }
> = {
  lofi: {
    label: "LoFi 音乐",
    title: "深夜窗边 LoFi",
    prompt: "温暖台灯照亮书桌与窗台，夜雨缓慢滑落，画面柔和、安静，适合循环。",
  },
  ambient: {
    label: "环境音乐",
    title: "森林晨雾环境音乐",
    prompt: "晨雾穿过森林树梢，空气安静，光线温和，画面自然且适合长时间循环。",
  },
  meditation: {
    label: "冥想音乐",
    title: "静水冥想背景",
    prompt: "极简静水与柔和晨光，镜头平稳，气氛安定沉静，适合冥想与深呼吸。",
  },
};

export function Dashboard({ initialTheme = "lofi" }: DashboardProps) {
  const router = useRouter();
  const initialPreset = THEME_PRESETS[initialTheme] || THEME_PRESETS.lofi;
  const [models, setModels] = useState<VideoModel[]>([]);
  const [sourceMode, setSourceMode] = useState<SourceMode>("image_to_video");
  const [title, setTitle] = useState(initialPreset.title);
  const [prompt, setPrompt] = useState(initialPreset.prompt);
  const [loopCount, setLoopCount] = useState(3);
  const [videoModelKey, setVideoModelKey] = useState("");
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [audioAssets, setAudioAssets] = useState<Asset[]>([]);
  const [imageAsset, setImageAsset] = useState<Asset | null>(null);
  const [videoAsset, setVideoAsset] = useState<Asset | null>(null);
  const [audioUploading, setAudioUploading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [videoPreviewReady, setVideoPreviewReady] = useState(false);
  const [videoPreviewFailed, setVideoPreviewFailed] = useState(false);

  useEffect(() => {
    async function bootstrap() {
      const modelList = await getVideoModels();
      startTransition(() => {
        setModels(modelList);
        if (modelList[0]) {
          setVideoModelKey((current) => current || modelList[0].key);
        }
      });
    }

    bootstrap().catch((error: Error) => {
      setErrorMessage(error.message);
    });
  }, []);

  const selectedModel = models.find((model) => model.key === videoModelKey);
  const totalAudioDuration = audioAssets.reduce((sum, asset) => sum + (asset.duration_seconds || 0), 0);
  const estimatedDurationSeconds = totalAudioDuration * loopCount;
  const previewAsset = sourceMode === "image_to_video" ? imageAsset : videoAsset;
  const previewModeLabel = sourceMode === "image_to_video" ? "图片生成短片" : "本地短片延展";
  const estimatedModelCost = sourceMode === "image_to_video" ? selectedModel?.estimated_cost_usd || 0 : 0;
  const themeLabel = (THEME_PRESETS[initialTheme] || THEME_PRESETS.lofi).label;
  const previewDurationLabel = useMemo(() => {
    if (sourceMode === "uploaded_video") {
      return formatDurationLabel(videoAsset?.duration_seconds || null);
    }
    return `${selectedModel?.estimated_clip_seconds || 5} 秒`;
  }, [selectedModel, sourceMode, videoAsset]);

  async function handleAudioUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setAudioUploading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const uploaded = await uploadAudio(files);
      setAudioAssets((current) => [...current, ...uploaded]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "音频上传失败");
    } finally {
      setAudioUploading(false);
      event.target.value = "";
    }
  }

  async function handleImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageUploading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const uploaded = await uploadImage(file);
      setImageAsset(uploaded);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "图片上传失败");
    } finally {
      setImageUploading(false);
      event.target.value = "";
    }
  }

  async function handleVideoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setVideoUploading(true);
    setErrorMessage("");
    setSuccessMessage("");
    setVideoPreviewReady(false);
    setVideoPreviewFailed(false);
    try {
      const uploaded = await uploadVideo(file);
      setVideoAsset(uploaded);
      setSuccessMessage(`短片已上传：${uploaded.original_name}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "视频上传失败");
    } finally {
      setVideoUploading(false);
      event.target.value = "";
    }
  }

  function removeAudioAsset(assetId: number) {
    setAudioAssets((current) => current.filter((asset) => asset.id !== assetId));
  }

  function resetSourceAsset(mode: SourceMode) {
    setSourceMode(mode);
    setErrorMessage("");
    setSuccessMessage("");
    setVideoPreviewReady(false);
    setVideoPreviewFailed(false);
    if (mode === "image_to_video") {
      setVideoAsset(null);
      return;
    }
    setImageAsset(null);
  }

  async function handleCreateJob(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (audioAssets.length === 0) {
      setErrorMessage("请先上传至少一段音频。");
      return;
    }
    if (sourceMode === "image_to_video" && (!imageAsset || !videoModelKey || !prompt.trim())) {
      setErrorMessage("图片模式需要图片、提示词和模型。");
      return;
    }
    if (sourceMode === "uploaded_video" && !videoAsset) {
      setErrorMessage("请先上传本地短片。");
      return;
    }

    setFormSubmitting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const created = await createJob({
        title: title.trim(),
        input_mode: sourceMode,
        prompt: sourceMode === "image_to_video" ? prompt.trim() : undefined,
        image_asset_id: sourceMode === "image_to_video" ? imageAsset?.id : undefined,
        source_video_asset_id: sourceMode === "uploaded_video" ? videoAsset?.id : undefined,
        audio_asset_ids: audioAssets.map((asset) => asset.id),
        audio_loop_count: loopCount,
        video_model_key: sourceMode === "image_to_video" ? videoModelKey : undefined,
        aspect_ratio: aspectRatio,
      });
      setSuccessMessage("任务已创建。");
      startTransition(() => {
        router.push(`/jobs/${created.id}`);
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "创建任务失败");
    } finally {
      setFormSubmitting(false);
    }
  }

  return (
    <div className="workspace-grid">
      <div className="workspace-main">
        {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
        {successMessage ? <div className="banner-success">{successMessage}</div> : null}

        <form className="task-builder" id="task-builder-form" onSubmit={handleCreateJob}>
          <section className="surface-card section-card">
            <div className="section-heading">
              <div>
                <span className="section-kicker">任务名称</span>
                <h2>基础信息</h2>
              </div>
            </div>

            <label className="field">
              <span>标题</span>
              <input onChange={(event) => setTitle(event.target.value)} value={title} />
            </label>
          </section>

          <section className="surface-card section-card">
            <div className="section-heading">
              <div>
                <span className="section-kicker">音频素材</span>
                <h2>音频与循环</h2>
              </div>
            </div>

            <div className="field-grid two-column-grid">
              <label className="field">
                <span>上传音频</span>
                <label className="upload-zone compact-upload-zone">
                  <input accept="audio/*" multiple onChange={handleAudioUpload} type="file" />
                  <strong>{audioUploading ? "上传中…" : "添加音频"}</strong>
                </label>
              </label>

              <div className="field">
                <span>循环次数</span>
                <div className="stepper">
                  <button onClick={() => setLoopCount((count) => Math.max(1, count - 1))} type="button">
                    -
                  </button>
                  <strong>{loopCount}</strong>
                  <button onClick={() => setLoopCount((count) => count + 1)} type="button">
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="asset-chip-list">
              {audioAssets.length ? (
                audioAssets.map((asset) => (
                  <div className="asset-chip" key={asset.id}>
                    <div className="asset-chip-copy">
                      <strong>{asset.original_name}</strong>
                      <span>{formatDurationLabel(asset.duration_seconds)}</span>
                    </div>
                    <button onClick={() => removeAudioAsset(asset.id)} type="button">
                      移除
                    </button>
                  </div>
                ))
              ) : (
                <div className="empty-inline">还没有音频素材</div>
              )}
            </div>
          </section>

          <section className="surface-card section-card">
            <div className="section-heading">
              <div>
                <span className="section-kicker">视频来源</span>
                <h2>主画面</h2>
              </div>
            </div>

            <div className="mode-tabs" role="tablist" aria-label="视频来源模式">
              <button
                className={sourceMode === "image_to_video" ? "mode-tab active" : "mode-tab"}
                onClick={() => resetSourceAsset("image_to_video")}
                type="button"
              >
                图片生成短片
              </button>
              <button
                className={sourceMode === "uploaded_video" ? "mode-tab active" : "mode-tab"}
                onClick={() => resetSourceAsset("uploaded_video")}
                type="button"
              >
                上传本地短片
              </button>
            </div>

            {sourceMode === "image_to_video" ? (
              <div className="source-grid">
                <label className="field">
                  <span>上传图片</span>
                  <label className="upload-zone media-upload-zone">
                    <input accept="image/*" onChange={handleImageUpload} type="file" />
                    <strong>{imageUploading ? "上传中…" : imageAsset ? "替换图片" : "添加图片"}</strong>
                  </label>
                </label>

                <label className="field field-span-2">
                  <span>视频提示词</span>
                  <textarea onChange={(event) => setPrompt(event.target.value)} rows={4} value={prompt} />
                </label>
              </div>
            ) : (
              <div className="source-grid">
                <label className="field field-span-2">
                  <span>上传短片</span>
                  <label className="upload-zone media-upload-zone">
                    <input accept="video/*" onChange={handleVideoUpload} type="file" />
                    <strong>{videoUploading ? "上传中…" : videoAsset ? "替换短片" : "添加短片"}</strong>
                  </label>
                </label>

                {videoAsset ? (
                  <div className="uploaded-source-card">
                    <div className="uploaded-source-copy">
                      <span>已上传短片</span>
                      <strong>{videoAsset.original_name}</strong>
                    </div>
                    <div className="uploaded-source-meta">
                      <span>{formatDurationLabel(videoAsset.duration_seconds)}</span>
                      <span>
                        {videoAsset.width && videoAsset.height
                          ? `${videoAsset.width} × ${videoAsset.height}`
                          : "分辨率待识别"}
                      </span>
                      <span>{Math.max(1, Math.round(videoAsset.file_size / 1024 / 1024))} MB</span>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <section className="surface-card section-card">
            <div className="section-heading">
              <div>
                <span className="section-kicker">输出参数</span>
                <h2>模型与比例</h2>
              </div>
            </div>

            <div className="field-grid three-column-grid">
              <label className="field">
                <span>模型</span>
                <select disabled={sourceMode !== "image_to_video"} onChange={(event) => setVideoModelKey(event.target.value)} value={videoModelKey}>
                  {models.map((model) => (
                    <option key={model.key} value={model.key}>
                      {model.label} · {formatUsdLabel(model.estimated_cost_usd)}
                    </option>
                  ))}
                </select>
                <small className="field-note">
                  {sourceMode === "image_to_video"
                    ? selectedModel?.pricing_label || "模型费用按单次短片生成计算。"
                    : "本地短片模式不会产生模型生成费用。"}
                </small>
              </label>

              <label className="field">
                <span>比例</span>
                <select onChange={(event) => setAspectRatio(event.target.value)} value={aspectRatio}>
                  {["16:9", "9:16", "1:1", "4:5"].map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </label>

              <div className="field">
                <span>短片长度</span>
                <div className="static-display">{previewDurationLabel}</div>
              </div>
            </div>
          </section>
        </form>
      </div>

      <aside className="workspace-sidebar">
        <section className="surface-card preview-card">
          <div className="section-heading compact-heading">
            <div>
              <span className="section-kicker">预览</span>
              <h2>{previewModeLabel}</h2>
            </div>
          </div>

          <div className="preview-stage">
            {previewAsset ? (
              previewAsset.asset_type === "video" ? (
                <video
                  className="preview-media"
                  controls
                  onError={() => {
                    setVideoPreviewFailed(true);
                    setVideoPreviewReady(false);
                  }}
                  onLoadedData={() => {
                    setVideoPreviewReady(true);
                    setVideoPreviewFailed(false);
                  }}
                  playsInline
                  preload="metadata"
                  src={toAbsoluteUrl(previewAsset.url)}
                />
              ) : (
                <img alt={previewAsset.original_name} className="preview-media" src={toAbsoluteUrl(previewAsset.url)} />
              )
            ) : (
              <div className="preview-placeholder">等待素材</div>
            )}
          </div>

          {previewAsset?.asset_type === "video" ? (
            <div className="preview-status-card">
              <div className="preview-status-copy">
                <span>当前短片</span>
                <strong>{previewAsset.original_name}</strong>
              </div>
              <div className="preview-status-meta">
                <span>{formatDurationLabel(previewAsset.duration_seconds)}</span>
                <span>
                  {previewAsset.width && previewAsset.height
                    ? `${previewAsset.width} × ${previewAsset.height}`
                    : "分辨率待识别"}
                </span>
                <span>
                  {videoPreviewFailed
                    ? "浏览器内嵌预览失败"
                    : videoPreviewReady
                      ? "预览已加载"
                      : "正在加载预览"}
                </span>
              </div>
              <div className="preview-status-actions">
                <a
                  className="secondary-link"
                  href={toAbsoluteUrl(previewAsset.url)}
                  rel="noreferrer"
                  target="_blank"
                >
                  新窗口打开
                </a>
                <a
                  className="ghost-button"
                  href={toAbsoluteUrl(previewAsset.download_url)}
                  rel="noreferrer"
                  target="_blank"
                >
                  下载源文件
                </a>
              </div>
            </div>
          ) : null}
        </section>

        <section className="surface-card summary-card-stack">
          <div className="section-heading compact-heading">
            <div>
              <span className="section-kicker">输出摘要</span>
              <h2>本次任务</h2>
            </div>
          </div>

          <div className="summary-metric-grid">
            <div className="summary-metric">
              <span>音频段数</span>
              <strong>{audioAssets.length}</strong>
            </div>
            <div className="summary-metric">
              <span>循环次数</span>
              <strong>{loopCount}</strong>
            </div>
            <div className="summary-metric">
              <span>输出时长</span>
              <strong>{formatDurationLabel(estimatedDurationSeconds)}</strong>
            </div>
            <div className="summary-metric">
              <span>模型费用</span>
              <strong>{sourceMode === "image_to_video" ? formatUsdLabel(estimatedModelCost) : "US$0.00"}</strong>
            </div>
          </div>

          <dl className="summary-list">
            <div>
              <dt>来源模式</dt>
              <dd>{previewModeLabel}</dd>
            </div>
            <div>
              <dt>主题</dt>
              <dd>{themeLabel}</dd>
            </div>
            <div>
              <dt>模型</dt>
              <dd>{sourceMode === "image_to_video" ? selectedModel?.label || "未选择" : "本地短片"}</dd>
            </div>
            <div>
              <dt>费用说明</dt>
              <dd>{sourceMode === "image_to_video" ? selectedModel?.pricing_label || "按单次短片生成计费" : "本地短片模式不调用模型"}</dd>
            </div>
            <div>
              <dt>画面素材</dt>
              <dd>{previewAsset?.original_name || "未上传"}</dd>
            </div>
          </dl>

          <button className="primary-button full-width-button" disabled={formSubmitting} form="task-builder-form" type="submit">
            {formSubmitting ? "创建中…" : "开始生成"}
          </button>
        </section>
      </aside>
    </div>
  );
}
