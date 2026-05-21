import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";

const THEMES = [
  {
    key: "lofi",
    title: "LoFi 音乐",
    href: "/create?theme=lofi",
    status: "已启用",
    accent: "landing-theme-primary",
  },
  {
    key: "ambient",
    title: "环境音乐",
    href: "/create?theme=ambient",
    status: "预留",
    accent: "landing-theme-muted",
  },
  {
    key: "meditation",
    title: "冥想音乐",
    href: "/create?theme=meditation",
    status: "预留",
    accent: "landing-theme-muted",
  },
];

export default function HomePage() {
  return (
    <AppFrame
      activeNav="home"
      actions={
        <>
          <Link className="secondary-link" href="/jobs">
            任务中心
          </Link>
          <Link className="primary-button inline-action" href="/create?theme=lofi">
            新建任务
          </Link>
        </>
      }
      subtitle="选择当前工作主题"
      title="首页"
    >
      <section className="home-focus-grid">
        <article className="surface-card home-focus-card">
          <span className="section-kicker">当前主题</span>
          <h2>LoFi 音乐</h2>
          <p>本地音频、图片转短片、本地短片延展、长片输出与 YouTube 发布。</p>
          <div className="landing-stage-actions">
            <Link className="primary-button inline-action" href="/create?theme=lofi">
              进入工作流
            </Link>
          </div>
        </article>

        <article className="surface-card home-mini-panel">
          <div className="home-mini-row">
            <span>默认输入</span>
            <strong>本地素材</strong>
          </div>
          <div className="home-mini-row">
            <span>视频生成</span>
            <strong>fal.ai 模型切换</strong>
          </div>
          <div className="home-mini-row">
            <span>输出能力</span>
            <strong>下载 / YouTube 发布</strong>
          </div>
        </article>
      </section>

      <section className="landing-theme-grid">
        {THEMES.map((theme) => {
          const isReady = theme.status === "已启用";
          return (
            <article className={`landing-theme-card ${theme.accent}`} key={theme.key}>
              <div className="landing-theme-copy">
                <strong>{theme.title}</strong>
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
