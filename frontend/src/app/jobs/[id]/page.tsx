"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getJob } from "@/lib/api";
import { JobDetail } from "@/lib/types";
import { AppFrame } from "@/components/AppFrame";
import { JobInspector } from "@/components/JobInspector";

const TERMINAL_STATUSES = new Set(["completed", "failed"]);

type JobDetailPageProps = {
  params: {
    id: string;
  };
};

export default function JobDetailPage({ params }: JobDetailPageProps) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const jobId = Number(params.id);

  async function loadJob(showLoading = false) {
    if (!Number.isFinite(jobId)) return;
    if (showLoading) {
      setLoading(true);
    }
    try {
      const detail = await getJob(jobId);
      setJob(detail);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取任务失败");
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadJob(true).catch(() => undefined);
  }, [jobId]);

  const shouldPoll = job ? !TERMINAL_STATUSES.has(job.status) : true;

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === "hidden") {
        return;
      }
      loadJob().catch(() => undefined);
    }, 5000);

    return () => window.clearInterval(interval);
  }, [jobId, shouldPoll]);

  return (
    <AppFrame
      activeNav="jobs"
      actions={
        <>
          <Link className="secondary-link" href="/jobs">
            返回任务列表
          </Link>
          <Link className="secondary-link" href={`/jobs/${jobId}/logs`}>
            查看日志
          </Link>
          <Link className="secondary-link" href="/create?theme=lofi">
            新建任务
          </Link>
        </>
      }
      subtitle="预览结果、下载成片并管理发布。"
      title={job?.title || "读取中"}
    >
      {error ? <div className="banner-error">{error}</div> : null}
      <JobInspector job={job} loading={loading} onRefresh={() => loadJob(true)} showStandaloneLink={false} />
    </AppFrame>
  );
}
