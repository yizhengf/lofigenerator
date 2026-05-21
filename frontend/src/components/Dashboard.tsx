"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { createJob, getVideoModels, toAbsoluteUrl, uploadAudio, uploadImage, uploadVideo } from "@/lib/api";
import { formatDurationLabel, formatUsdLabel } from "@/lib/ui-format";
import { Asset, ProviderCredentialStatus, VideoModel } from "@/lib/types";
import { FalKeySettingsCard } from "@/components/FalKeySettingsCard";

type SourceMode = "image_to_video" | "uploaded_video";
type WizardStep = 0 | 1 | 2;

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

const STEPS: Array<{ id: WizardStep; title: string; eyebrow: string }> = [
  { id: 0, title: "音频", eyebrow: "步骤 1" },
  { id: 1, title: "画面", eyebrow: "步骤 2" },
  { id: 2, title: "输出", eyebrow: "步骤 3" },
];

const ASPECT_RATIOS = [
  { value: "16:9", title: "横屏", note: "YouTube 长视频", previewClass: "ratio-preview-16-9" },
  { value: "9:16", title: "竖屏", note: "Shorts / Reels", previewClass: "ratio-preview-9-16" },
  { value: "1:1", title: "方形", note: "通用封面感", previewClass: "ratio-preview-1-1" },
];

function getSourceModeLabel(mode: SourceMode) {
  return mode === "image_to_video" ? "图片生成短片" : "本地短片延展";
}

function getAspectRatioLabel(value: string) {
  return ASPECT_RATIOS.find((ratio) => ratio.value === value)?.title || "自定义";
}

export function Dashboard({ initialTheme = "lofi" }: DashboardProps) {
  const router = useRouter();
  const initialPreset = THEME_PRESETS[initialTheme] || THEME_PRESETS.lofi;

  const [currentStep, setCurrentStep] = useState<WizardStep>(0);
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
  const [falStatus, setFalStatus] = useState<ProviderCredentialStatus>({
    configured: false,
    masked_value: null,
    source: "missing",
  });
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
  const previewModeLabel = getSourceModeLabel(sourceMode);
  const estimatedModelCost = sourceMode === "image_to_video" ? selectedModel?.estimated_cost_usd || 0 : 0;
  const themeLabel = (THEME_PRESETS[initialTheme] || THEME_PRESETS.lofi).label;
  const previewDurationLabel = useMemo(() => {
    if (sourceMode === "uploaded_video") {
      return formatDurationLabel(videoAsset?.duration_seconds || null);
    }
    return `${selectedModel?.estimated_clip_seconds || 5} 秒`;
  }, [selectedModel, sourceMode, videoAsset]);
  const falConfigured = falStatus.configured;
  const isImageMode = sourceMode === "image_to_video";

  const aspectRatioPicker = (
    <div className="ratio-picker" role="radiogroup" aria-label="输出比例">
      {ASPECT_RATIOS.map((ratio) => (
        <button
          aria-pressed={aspectRatio === ratio.value}
          className={`ratio-option ${aspectRatio === ratio.value ? "active" : ""}`}
          key={ratio.value}
          onClick={() => setAspectRatio(ratio.value)}
          type="button"
        >
          <span className={`ratio-preview ${ratio.previewClass}`} />
          <strong>{ratio.value}</strong>
          <small>
            {ratio.title} · {ratio.note}
          </small>
        </button>
      ))}
    </div>
  );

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

  function getStepBlocker(step: WizardStep): string | null {
    if (step === 0) {
      if (!title.trim()) return "请先填写任务标题。";
      if (audioAssets.length === 0) return "请先上传至少一段音频。";
      return null;
    }

    if (step === 1) {
      if (isImageMode) {
        if (!falConfigured) return "图片生成模式需要先保存 Fal API Key。";
        if (!imageAsset) return "请先上传图片素材。";
        if (!prompt.trim()) return "请先填写视频提示词。";
        return null;
      }
      if (!videoAsset) return "请先上传本地短片。";
      return null;
    }

    if (!aspectRatio) return "请先选择输出比例。";
    if (isImageMode && !videoModelKey) return "请先选择视频模型。";
    return null;
  }

  const currentBlocker = getStepBlocker(currentStep);
  const canGoNext = currentStep < 2 && !currentBlocker;
  const canSubmit = formSubmitting || Boolean(getStepBlocker(0) || getStepBlocker(1) || getStepBlocker(2));

  function handleContinue() {
    const blocker = getStepBlocker(currentStep);
    if (blocker) {
      setErrorMessage(blocker);
      return;
    }
    setErrorMessage("");
    setCurrentStep((step) => {
      if (step === 0) return 1;
      if (step === 1) return 2;
      return 2;
    });
  }

  function handleBack() {
    setErrorMessage("");
    setCurrentStep((step) => {
      if (step === 2) return 1;
      if (step === 1) return 0;
      return 0;
    });
  }

  async function handleCreateJob(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const blocker = getStepBlocker(0) || getStepBlocker(1) || getStepBlocker(2);
    if (blocker) {
      setErrorMessage(blocker);
      return;
    }

    setFormSubmitting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const created = await createJob({
        title: title.trim(),
        input_mode: sourceMode,
        prompt: isImageMode ? prompt.trim() : undefined,
        image_asset_id: isImageMode ? imageAsset?.id : undefined,
        source_video_asset_id: sourceMode === "uploaded_video" ? videoAsset?.id : undefined,
        audio_asset_ids: audioAssets.map((asset) => asset.id),
        audio_loop_count: loopCount,
        video_model_key: isImageMode ? videoModelKey : undefined,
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
    <div className="create-shell">
      {errorMessage ? <div className="banner-error">{errorMessage}</div> : null}
      {successMessage ? <div className="banner-success">{successMessage}</div> : null}

      <section className="surface-card create-hero">
        <div className="create-hero-copy">
          <span className="section-kicker">当前主题</span>
          <h2>{themeLabel}</h2>
        </div>

        <div className="wizard-stepper" role="tablist" aria-label="创建任务步骤">
          {STEPS.map((step) => {
            const isActive = currentStep === step.id;
            const isDone = currentStep > step.id;
            return (
              <button
                key={step.id}
                className={`wizard-step ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}
                onClick={() => setCurrentStep(step.id)}
                type="button"
              >
                <span>{step.eyebrow}</span>
                <strong>{step.title}</strong>
              </button>
            );
          })}
        </div>
      </section>

      <div className="create-layout">
        <form className="create-wizard" id="task-builder-form" onSubmit={handleCreateJob}>
          <section className="surface-card wizard-surface">
            <div className="wizard-surface-head">
              <div>
                <span className="section-kicker">{STEPS[currentStep].eyebrow}</span>
                <h2>{STEPS[currentStep].title}</h2>
              </div>
              {currentBlocker ? <div className="wizard-blocker">{currentBlocker}</div> : <div className="wizard-ready">当前步骤已就绪</div>}
            </div>

            {currentStep === 0 ? (
              <div className="wizard-section-stack">
                <div className="wizard-field-grid">
                  <label className="field">
                    <span>任务标题</span>
                    <input onChange={(event) => setTitle(event.target.value)} value={title} />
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

                <label className="field">
                  <span>上传音频</span>
                  <label className="upload-zone compact-upload-zone">
                    <input accept="audio/*" multiple onChange={handleAudioUpload} type="file" />
                    <strong>{audioUploading ? "上传中…" : "添加音频"}</strong>
                    <small>支持多段音频，系统会按循环次数合成</small>
                  </label>
                </label>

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
                    <div className="empty-inline empty-action">
                      <span className="empty-icon">♪</span>
                      <div>
                        <strong>还没有音频素材</strong>
                        <p>上传 mp3、wav 或 m4a 后继续。</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {currentStep === 1 ? (
              <div className="wizard-section-stack">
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

                <div className="field">
                  <span>输出比例</span>
                  {aspectRatioPicker}
                </div>

                {isImageMode ? (
                  <>
                    <FalKeySettingsCard compact onStatusChange={setFalStatus} showSettingsLink />

                    <div className="wizard-field-grid">
                      <label className="field">
                        <span>上传图片</span>
                        <label className="upload-zone media-upload-zone">
                          <input accept="image/*" onChange={handleImageUpload} type="file" />
                          <strong>{imageUploading ? "上传中…" : imageAsset ? "替换图片" : "添加图片"}</strong>
                          <small>建议使用清晰横图、竖图或方图</small>
                        </label>
                      </label>

                      <label className="field field-span-2">
                        <span>视频提示词</span>
                        <textarea onChange={(event) => setPrompt(event.target.value)} rows={5} value={prompt} />
                      </label>
                    </div>
                  </>
                ) : (
                  <div className="wizard-field-grid">
                    <label className="field field-span-2">
                      <span>上传短片</span>
                      <label className="upload-zone media-upload-zone">
                        <input accept="video/*" onChange={handleVideoUpload} type="file" />
                        <strong>{videoUploading ? "上传中…" : videoAsset ? "替换短片" : "添加短片"}</strong>
                        <small>用于循环、拼接与长片输出</small>
                      </label>
                    </label>

                    {videoAsset ? (
                      <div className="uploaded-source-card field-span-2">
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
              </div>
            ) : null}

            {currentStep === 2 ? (
              <div className="wizard-section-stack">
                <div className="wizard-field-grid wizard-output-grid">
                  <label className="field">
                    <span>模型</span>
                    <select
                      disabled={!isImageMode}
                      onChange={(event) => setVideoModelKey(event.target.value)}
                      value={videoModelKey}
                    >
                      {models.map((model) => (
                        <option key={model.key} value={model.key}>
                          {model.label} · {formatUsdLabel(model.estimated_cost_usd)}
                        </option>
                      ))}
                    </select>
                    <small className="field-note">
                      {isImageMode
                        ? selectedModel?.pricing_label || "模型费用按单次短片生成计算。"
                        : "本地短片模式不会产生模型生成费用。"}
                    </small>
                  </label>

                  <label className="field">
                    <span>比例</span>
                    <div className="static-display">{aspectRatio} · {getAspectRatioLabel(aspectRatio)}</div>
                  </label>

                  <div className="field">
                    <span>短片长度</span>
                    <div className="static-display">{previewDurationLabel}</div>
                  </div>
                </div>

                <div className="wizard-review-grid">
                  <div className="wizard-review-card">
                    <span>音频素材</span>
                    <strong>{audioAssets.length} 段</strong>
                  </div>
                  <div className="wizard-review-card">
                    <span>来源模式</span>
                    <strong>{previewModeLabel}</strong>
                  </div>
                  <div className="wizard-review-card">
                    <span>输出比例</span>
                    <strong>{aspectRatio}</strong>
                  </div>
                  <div className="wizard-review-card">
                    <span>预计时长</span>
                    <strong>{formatDurationLabel(estimatedDurationSeconds)}</strong>
                  </div>
                  <div className="wizard-review-card">
                    <span>预计费用</span>
                    <strong>{isImageMode ? formatUsdLabel(estimatedModelCost) : "US$0.00"}</strong>
                  </div>
                </div>
              </div>
            ) : null}

            <div className="wizard-actions">
              <button className="ghost-button" disabled={currentStep === 0} onClick={handleBack} type="button">
                上一步
              </button>

              {currentStep < 2 ? (
                <button className="primary-button" disabled={!canGoNext} onClick={handleContinue} type="button">
                  下一步
                </button>
              ) : (
                <button className="primary-button" disabled={canSubmit} type="submit">
                  {formSubmitting ? "创建中…" : "开始生成"}
                </button>
              )}
            </div>
          </section>
        </form>

        <aside className="workspace-sidebar create-sidebar">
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
                <div className="preview-placeholder">
                  <span className="empty-icon">▣</span>
                  <strong>等待画面素材</strong>
                  <p>上传图片或短片后会在这里预览。</p>
                </div>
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
              </div>
            ) : null}
          </section>

          <section className="surface-card summary-card-stack create-summary-card">
            <div className="section-heading compact-heading">
              <div>
                <span className="section-kicker">任务摘要</span>
                <h2>本次输出</h2>
              </div>
            </div>

            <div className="summary-metric-grid">
              <div className="summary-metric">
                <span>当前步骤</span>
                <strong>{STEPS[currentStep].title}</strong>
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
                <strong>{isImageMode ? formatUsdLabel(estimatedModelCost) : "US$0.00"}</strong>
              </div>
            </div>

            <dl className="summary-list">
              <div>
                <dt>主题</dt>
                <dd>{themeLabel}</dd>
              </div>
              <div>
                <dt>来源模式</dt>
                <dd>{previewModeLabel}</dd>
              </div>
              <div>
                <dt>模型</dt>
                <dd>{isImageMode ? selectedModel?.label || "未选择" : "本地短片"}</dd>
              </div>
              <div>
                <dt>比例</dt>
                <dd>
                  {aspectRatio} · {getAspectRatioLabel(aspectRatio)}
                </dd>
              </div>
              <div>
                <dt>画面素材</dt>
                <dd>{previewAsset?.original_name || "未上传"}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
