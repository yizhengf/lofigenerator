import {
  Asset,
  IntegrationSettings,
  Job,
  JobCreateInput,
  JobDetail,
  VideoModel,
  YouTubeAccount,
  YouTubeAccountsState,
  YouTubePublishInput,
  YouTubePublication,
} from "@/lib/types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options?.headers,
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `API error ${response.status}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json();
}

export function toAbsoluteUrl(url: string): string {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }
  return `${API_BASE_URL}${url}`;
}

export async function getVideoModels(): Promise<VideoModel[]> {
  return request<VideoModel[]>("/api/v1/models/video");
}

export async function getIntegrationSettings(): Promise<IntegrationSettings> {
  return request<IntegrationSettings>("/api/v1/settings/integrations");
}

export async function updateFalKey(apiKey: string): Promise<{ configured: boolean; masked_value: string | null; source: string; message: string }> {
  return request("/api/v1/settings/fal-key", {
    method: "PUT",
    body: JSON.stringify({ api_key: apiKey }),
  });
}

export async function getJobs(): Promise<Job[]> {
  return request<Job[]>("/api/v1/jobs");
}

export async function getJob(jobId: number): Promise<JobDetail> {
  return request<JobDetail>(`/api/v1/jobs/${jobId}`);
}

export async function createJob(payload: JobCreateInput): Promise<Job> {
  return request<Job>("/api/v1/jobs", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function retryJob(jobId: number): Promise<{ job_id: number; message: string }> {
  return request(`/api/v1/jobs/${jobId}/retry`, {
    method: "POST",
  });
}

export async function rerunFinalize(jobId: number): Promise<{ job_id: number; message: string }> {
  return request(`/api/v1/jobs/${jobId}/rerun-finalize`, {
    method: "POST",
  });
}

export async function retryPublish(jobId: number): Promise<{ job_id: number; message: string }> {
  return request(`/api/v1/jobs/${jobId}/retry-publish`, {
    method: "POST",
  });
}

export async function deleteJob(jobId: number): Promise<{ job_id: number; deleted: boolean; message: string }> {
  return request(`/api/v1/jobs/${jobId}`, {
    method: "DELETE",
  });
}

export async function requestYoutubePublish(
  jobId: number,
  payload: YouTubePublishInput
): Promise<{ job_id: number; message: string; enabled: boolean; publication: YouTubePublication | null }> {
  return request(`/api/v1/jobs/${jobId}/publish/youtube`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getYouTubeAccounts(): Promise<YouTubeAccountsState> {
  return request<YouTubeAccountsState>("/api/v1/youtube/accounts");
}

export async function disconnectYouTubeAccount(accountId: number): Promise<{ disconnected: boolean }> {
  return request(`/api/v1/youtube/accounts/${accountId}`, {
    method: "DELETE",
  });
}

export function getYouTubeConnectUrl(redirectTo?: string): string {
  const target = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
  return `${API_BASE_URL}/api/v1/youtube/connect${target}`;
}

export async function uploadAudio(files: File[]): Promise<Asset[]> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  const response = await request<{ assets: Asset[] }>("/api/v1/uploads/audio", {
    method: "POST",
    body: formData,
  });
  return response.assets;
}

export async function uploadImage(file: File): Promise<Asset> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await request<{ asset: Asset }>("/api/v1/uploads/image", {
    method: "POST",
    body: formData,
  });
  return response.asset;
}

export async function uploadVideo(file: File): Promise<Asset> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await request<{ asset: Asset }>("/api/v1/uploads/video", {
    method: "POST",
    body: formData,
  });
  return response.asset;
}
