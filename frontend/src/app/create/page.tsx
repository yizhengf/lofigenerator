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
      showPageHeader={false}
      title="新建任务"
    >
      <Dashboard initialTheme={theme} />
    </AppFrame>
  );
}
