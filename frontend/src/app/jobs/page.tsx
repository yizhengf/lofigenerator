import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";
import { JobsBoard } from "@/components/JobsBoard";

export default function JobsPage() {
  return (
    <AppFrame
      activeNav="jobs"
      actions={
        <Link className="primary-button inline-action" href="/create?theme=lofi">
          新建任务
        </Link>
      }
      subtitle="集中查看进度、发布状态与最近更新时间。"
      title="任务中心"
    >
      <JobsBoard />
    </AppFrame>
  );
}
