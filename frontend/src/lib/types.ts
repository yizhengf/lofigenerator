export type Asset = {
  id: number;
  asset_type: "image" | "audio" | "video";
  source_type: string;
  original_name: string;
  mime_type: string;
  file_size: number;
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
  url: string;
  download_url: string;
  created_at: string;
};

export type VideoModel = {
  key: string;
  label: string;
  provider: string;
  description: string;
  endpoint_id: string;
  estimated_clip_seconds: number;
  supported_aspect_ratios: string[];
  estimated_cost_usd: number;
  pricing_label: string;
};

export type ProviderCredentialStatus = {
  configured: boolean;
  masked_value: string | null;
  source: "database" | "environment" | "missing" | string;
};

export type IntegrationSettings = {
  fal: ProviderCredentialStatus;
};

export type JobEvent = {
  id: number;
  level: "info" | "warning" | "error";
  stage: string;
  message: string;
  created_at: string;
};

export type YouTubeAccount = {
  id: number;
  channel_id: string;
  channel_title: string;
  channel_handle: string | null;
  thumbnail_url: string | null;
  google_account_email: string | null;
  google_account_name: string | null;
  google_account_picture: string | null;
  connected_at: string;
  scopes: string[];
};

export type YouTubeAccountsState = {
  oauth_configured: boolean;
  accounts: YouTubeAccount[];
};

export type YouTubePublication = {
  id: number;
  youtube_account_id: number | null;
  youtube_account_title: string | null;
  attempt_count: number;
  title: string;
  description: string | null;
  tags: string[];
  privacy_status: "private" | "public" | "unlisted";
  status: string;
  youtube_video_id: string | null;
  youtube_video_url: string | null;
  error_message: string | null;
  published_at: string | null;
  updated_at: string;
};

export type JobState = {
  run_status: string;
  run_label: string;
  run_step: string;
  publish_status: string;
  publish_label: string;
  latest_error: string | null;
  has_output: boolean;
  is_active: boolean;
};

export type JobActions = {
  retry_generation: boolean;
  rerun_finalize: boolean;
  retry_publish: boolean;
  publish_to_youtube: boolean;
  delete: boolean;
};

export type Job = {
  id: number;
  title: string;
  input_mode: "image_to_video" | "uploaded_video";
  status: string;
  stage: string;
  provider: string;
  video_model_key: string;
  prompt: string | null;
  aspect_ratio: string;
  audio_loop_count: number;
  target_duration_seconds: number | null;
  clip_duration_seconds: number | null;
  error_message: string | null;
  youtube_publish_requested: boolean;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  image_asset: Asset;
  source_video_asset: Asset | null;
  audio_assets: Asset[];
  soundtrack_asset: Asset | null;
  clip_asset: Asset | null;
  final_video_asset: Asset | null;
  youtube_publication: YouTubePublication | null;
  state: JobState;
  actions: JobActions;
};

export type JobDetail = Job & {
  events: JobEvent[];
};

export type JobCreateInput = {
  title: string;
  input_mode: "image_to_video" | "uploaded_video";
  prompt?: string;
  image_asset_id?: number;
  source_video_asset_id?: number;
  audio_asset_ids: number[];
  audio_loop_count: number;
  video_model_key?: string;
  aspect_ratio: string;
};

export type YouTubePublishInput = {
  youtube_account_id: number;
  title: string;
  description: string;
  tags: string[];
  privacy_status: "private" | "public" | "unlisted";
};
