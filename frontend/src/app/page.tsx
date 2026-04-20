import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";

const THEMES = [
  {
    key: "lofi",
    title: "LoFi 音乐",
    description: "学习、放松、长时陪伴",
    href: "/create?theme=lofi",
    status: "已启用",
    accent: "landing-theme-primary",
  },
  {
    key: "ambient",
    title: "环境音乐",
    description: "雨声、海浪、森林氛围",
    href: "/create?theme=ambient",
    status: "预留",
    accent: "landing-theme-muted",
  },
  {
    key: "meditation",
    title: "冥想音乐",
    description: "慢节奏、静水、极简画面",
    href: "/create?theme=meditation",
    status: "预留",
    accent: "landing-theme-muted",
  },
];

export default function HomePage() {
  return (
    <AppFrame
      activeNav="home"
      showPageHeader={false}
      actions={
        <>
          <Link className="secondary-link" href="/jobs">
            任务列表
          </Link>
          <Link className="primary-button inline-action" href="/create?theme=lofi">
            进入 LoFi 工作台
          </Link>
        </>
      }
      title="选择主题"
    >
      <section className="landing-stage">
        <div className="landing-stage-copy">
          <span className="landing-badge">LOFI VIDEO STUDIO</span>
          <h1>选择主题</h1>
          <p>从一个工作流开始。</p>
          <div className="landing-stage-actions">
            <Link className="primary-button inline-action" href="/create?theme=lofi">
              进入 LoFi
            </Link>
            <Link className="secondary-link" href="/jobs">
              查看任务
            </Link>
          </div>
        </div>

        <div className="landing-stage-visual">
          <div className="landing-stage-orb" />
          <div className="landing-preview-panel">
            <span>当前主题</span>
            <strong>LoFi 音乐</strong>
            <p>音频上传 · 图片转视频 / 视频循环 · 长片输出</p>
          </div>
          <div className="landing-preview-meta">
            <div>
              <span>默认入口</span>
              <strong>本地素材</strong>
            </div>
            <div>
              <span>视频生成</span>
              <strong>fal.ai 模型可切换</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-theme-grid">
        {THEMES.map((theme) => {
          const isReady = theme.status === "已启用";
          return (
            <article className={`landing-theme-card ${theme.accent}`} key={theme.key}>
              <div className="landing-theme-topline">
                <span>{theme.status}</span>
              </div>
              <div className="landing-theme-copy">
                <strong>{theme.title}</strong>
                <p>{theme.description}</p>
              </div>
              {isReady ? (
                <Link className="primary-button" href={theme.href}>
                  进入主题
                </Link>
              ) : (
                <button className="ghost-button" disabled type="button">
                  敬请期待
                </button>
              )}
            </article>
          );
        })}
      </section>
    </AppFrame>
  );
}
