import Link from "next/link";
import { ReactNode } from "react";

type AppFrameProps = {
  activeNav: "home" | "create" | "jobs" | "youtube" | "settings";
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  showPageHeader?: boolean;
  children: ReactNode;
};

function NavIcon({ name }: { name: "home" | "create" | "jobs" | "youtube" | "settings" }) {
  if (name === "home") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 10.5L12 3l9 7.5" />
        <path d="M5 9.5V21h14V9.5" />
      </svg>
    );
  }

  if (name === "create") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    );
  }

  if (name === "jobs") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 6h16" />
        <path d="M4 12h16" />
        <path d="M4 18h10" />
      </svg>
    );
  }

  if (name === "youtube") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="6" width="18" height="12" rx="4" />
        <path d="M10 9.5l5 2.5-5 2.5z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v4" />
      <path d="M12 17v4" />
      <path d="M3 12h4" />
      <path d="M17 12h4" />
      <path d="M5.6 5.6l2.8 2.8" />
      <path d="M15.6 15.6l2.8 2.8" />
      <path d="M18.4 5.6l-2.8 2.8" />
      <path d="M8.4 15.6l-2.8 2.8" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  );
}

const NAV_ITEMS = [
  { key: "home", label: "首页", href: "/" },
  { key: "create", label: "新建任务", href: "/create?theme=lofi" },
  { key: "jobs", label: "任务中心", href: "/jobs" },
  { key: "youtube", label: "YouTube", href: "/youtube" },
  { key: "settings", label: "设置", href: "/settings" },
] as const;

function sectionLabel(activeNav: AppFrameProps["activeNav"]) {
  return NAV_ITEMS.find((item) => item.key === activeNav)?.label || "工作台";
}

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
      <aside className="studio-sidebar">
        <Link className="studio-brand" href="/">
          <span className="studio-brand-mark">LS</span>
          <div className="studio-brand-copy">
            <strong>LoFi Studio</strong>
            <span>Audio to long-form video</span>
          </div>
        </Link>

        <div className="sidebar-section-label">Workspace</div>
        <nav className="studio-sidebar-nav" aria-label="主要导航">
          {NAV_ITEMS.map((item) => (
            <Link
              className={activeNav === item.key ? "sidebar-nav-link active" : "sidebar-nav-link"}
              href={item.href}
              key={item.key}
            >
              <span className="sidebar-nav-icon">
                <NavIcon name={item.key} />
              </span>
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-status">
            <span className="sidebar-status-dot" />
            <strong>API 在线</strong>
          </div>
          <p>本地工作台</p>
        </div>
      </aside>

      <div className="studio-main">
        <header className="studio-topbar">
          <div className="studio-topbar-copy">
            <span className="studio-topbar-label">LoFi Video Studio</span>
            <strong>{sectionLabel(activeNav)}</strong>
          </div>

          <div className="studio-topbar-actions">
            <div className="worker-badge">
              <span className="live-dot" />
              Worker 运行中
            </div>
            {actions ? <div className="page-header-actions">{actions}</div> : null}
          </div>
        </header>

        <main className="workspace-shell">
          {showPageHeader ? (
            <section className="page-header">
              <div className="page-header-copy">
                <h1>{title}</h1>
                {subtitle ? <p>{subtitle}</p> : null}
              </div>
            </section>
          ) : null}

          <div className="page-body">{children}</div>
        </main>
      </div>
    </div>
  );
}
