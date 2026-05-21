import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";
import { IntegrationSettingsPanel } from "@/components/IntegrationSettingsPanel";

export default function SettingsPage() {
  return (
    <AppFrame
      activeNav="settings"
      actions={
        <>
          <Link className="secondary-link" href="/create?theme=lofi">
            新建任务
          </Link>
          <Link className="secondary-link" href="/jobs">
            任务列表
          </Link>
        </>
      }
      title="设置"
    >
      <IntegrationSettingsPanel />
    </AppFrame>
  );
}
