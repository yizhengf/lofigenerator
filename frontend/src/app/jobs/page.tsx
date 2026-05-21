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
      showPageHeader={false}
      title="任务中心"
    >
      <JobsBoard />
    </AppFrame>
  );
}
