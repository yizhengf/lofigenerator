import Link from "next/link";

import { AppFrame } from "@/components/AppFrame";
import { Dashboard } from "@/components/Dashboard";

type CreatePageProps = {
  searchParams?: {
    theme?: string;
  };
};

export default function CreatePage({ searchParams }: CreatePageProps) {
  const theme = searchParams?.theme || "lofi";

  return (
    <AppFrame
      activeNav="create"
      actions={
        <>
          <Link className="secondary-link" href="/">
            返回首页
          </Link>
          <Link className="secondary-link" href="/jobs">
            任务列表
          </Link>
        </>
      }
      subtitle="上传素材并生成长视频。"
      title="新建任务"
    >
      <Dashboard initialTheme={theme} />
    </AppFrame>
  );
}
