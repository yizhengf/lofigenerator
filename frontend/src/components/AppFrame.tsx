import Link from "next/link";
import { ReactNode } from "react";

type AppFrameProps = {
  activeNav: "home" | "create" | "jobs" | "youtube";
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  showPageHeader?: boolean;
  children: ReactNode;
};

export function AppFrame({
  activeNav,
  title,
  subtitle,
  actions,
  showPageHeader = true,
  children,
}: AppFrameProps) {
  return (
    <div className="app-shell">
      <header className="studio-topbar">
        <div className="studio-brand">
          <span className="studio-brand-mark">LS</span>
          <div>
            <p>LoFi Video Studio</p>
            <strong>视频工作台</strong>
          </div>
        </div>

        <nav className="studio-nav" aria-label="主要导航">
          <Link className={activeNav === "home" ? "studio-nav-link active" : "studio-nav-link"} href="/">
            首页
          </Link>
          <Link className={activeNav === "create" ? "studio-nav-link active" : "studio-nav-link"} href="/create">
            新建任务
          </Link>
          <Link className={activeNav === "jobs" ? "studio-nav-link active" : "studio-nav-link"} href="/jobs">
            任务列表
          </Link>
          <Link className={activeNav === "youtube" ? "studio-nav-link active" : "studio-nav-link"} href="/youtube">
            YouTube
          </Link>
        </nav>
      </header>

      <main className="workspace-shell">
        {showPageHeader ? (
          <section className="page-header">
            <div className="page-header-copy">
              <h1>{title}</h1>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            {actions ? <div className="page-header-actions">{actions}</div> : null}
          </section>
        ) : null}

        <div className="page-body">{children}</div>
      </main>
    </div>
  );
}
