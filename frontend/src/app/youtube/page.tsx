import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";
import { YouTubeSettingsPanel } from "@/components/YouTubeSettingsPanel";

export default function YouTubePage() {
  return (
    <AppFrame
      activeNav="youtube"
      actions={
        <Link className="secondary-link" href="/jobs">
          任务列表
        </Link>
      }
      subtitle="管理已连接频道。"
      title="YouTube 频道"
    >
      <YouTubeSettingsPanel />
    </AppFrame>
  );
}
