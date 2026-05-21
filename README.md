# LoFi 视频工作台

补充文档：

- 工程评估说明：[`docs/engineering-review-brief.md`](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/docs/engineering-review-brief.md)
- V1 发布系统架构：[`docs/v1-release-architecture.md`](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/docs/v1-release-architecture.md)
- Product Hunt Alpha 发布检查清单：[`docs/product-hunt-alpha-checklist.md`](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/docs/product-hunt-alpha-checklist.md)

一个前后端分离的 LoFi 视频生成工具，依照你提供的 n8n workflow 核心逻辑改写成 Web App：

- 前端上传一段或多段音频
- 设置循环次数，决定最终视频总时长
- 上传图片作为主视觉，或直接上传本地短片
- 使用 `fal.ai` 的图片转视频模型生成短片，或使用本地短片直接 loop
- 由后端用 FFmpeg 将短片延展到音频长度
- 输出可预览、可下载的最终视频
- 绑定 YouTube 频道并将最终视频排入自动发布

## 项目结构

```text
lofi-video-studio/
├─ backend/
│  ├─ app/
│  │  ├─ routers/
│  │  ├─ services/
│  │  ├─ config.py
│  │  ├─ database.py
│  │  ├─ main.py
│  │  ├─ models.py
│  │  └─ schemas.py
│  ├─ .env.example
│  └─ requirements.txt
├─ frontend/
│  ├─ src/
│  │  ├─ app/
│  │  ├─ components/
│  │  └─ lib/
│  ├─ .env.example
│  └─ package.json
└─ README.md
```

## 功能摘要

### 已完成

- 多段音频上传与排序式拼接
- 音频循环次数设置
- 图片上传
- 本地短片上传
- `fal.ai` 模型选择
- 背景任务队列与状态轮询
- 最终视频预览与下载
- YouTube OAuth 绑定页
- YouTube 频道信息读取
- 任务详情页直接排入 YouTube 发布

### 当前预留，尚未实现

- 多用户、登录、订阅、权限管理
- 云端对象存储（当前为本地磁盘）
- YouTube 封面自动上传

## 后端环境变量

请在 `backend/` 内创建 `.env`，可参考 `.env.example`：

```env
FAL_KEY=your_fal_api_key
PUBLIC_API_BASE_URL=http://127.0.0.1:8000
FRONTEND_APP_URL=http://127.0.0.1:3021
APP_SECRET=replace_with_random_secret
YOUTUBE_CLIENT_ID=your_google_oauth_client_id
YOUTUBE_CLIENT_SECRET=your_google_oauth_client_secret
FAL_POLL_INTERVAL_SECONDS=4
WORKER_POLL_INTERVAL_SECONDS=2
MAX_FAL_WAIT_SECONDS=1200
```

## 前端环境变量

请在 `frontend/` 内创建 `.env.local`，可参考 `.env.example`：

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

## 本地开发方式

### 1. 启动后端

需求：

- Python 3.9+
- FFmpeg / FFprobe

安装与执行：

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

后端提供：

- REST API
- SQLite 数据库
- 本地文件存储
- 背景 worker

### 2. 启动前端

需求：

- Node.js 18+

安装与执行：

```bash
cd frontend
npm install
npm run dev
```

若你固定使用 `3021` 连接，可直接执行：

```bash
npm run dev:3021
```

说明：

- `npm run dev` 会先自动清除 Next.js 开发缓存（`.next`），避免 chunk 丢失后出现「页面没渲染 / CSS 消失」的情况
- `npm run dev:3021` 也会先清缓存，再固定启动在 `http://127.0.0.1:3021`
- `npm run build` 也会先清缓存，避免旧的 build artifact 污染正式输出
- 若前端仍出现无样式或白页，先停止当前 dev server，再重新执行一次 `npm run dev`

默认网址：

- 前端：[http://127.0.0.1:3000](http://127.0.0.1:3000)
- 后端：[http://127.0.0.1:8000](http://127.0.0.1:8000)
- Swagger 文件：[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

## 使用流程

1. 在首页上传一段或多段音频
2. 设置循环次数
3. 上传主视觉图片
4. 二选一：
   - 图片生成模式：填写视频提示词并选择 `fal.ai` 模型
   - 本地短片模式：直接上传一支本地短片
5. 选择画面比例
6. 创建任务
7. 等待系统：
   - 拼接音频
   - 图片模式：送出 fal.ai 任务并下载短片
   - 本地短片模式：整理比例并使用上传短片
   - 以 FFmpeg 输出最终长视频
8. 在任务详情页预览与下载
9. 若要发布到 YouTube：
   - 先到 `/youtube` 完成频道绑定
   - 回到任务详情页填写 YouTube 标题、描述、标签与隐私设置
   - 按下「发布到 YouTube」，系统会交给背景 worker 上传

## API 重点

### 上传

- `POST /api/v1/uploads/audio`
- `POST /api/v1/uploads/image`
- `POST /api/v1/uploads/video`

### 模型

- `GET /api/v1/models/video`

### 任务

- `POST /api/v1/jobs`
- `GET /api/v1/jobs`
- `GET /api/v1/jobs/{job_id}`
- `GET /api/v1/jobs/{job_id}/events`
- `POST /api/v1/jobs/{job_id}/retry`
- `POST /api/v1/jobs/{job_id}/publish/youtube`

### YouTube

- `GET /api/v1/youtube/account`
- `GET /api/v1/youtube/connect`
- `GET /api/v1/youtube/callback`
- `DELETE /api/v1/youtube/account`

### 文件

- `GET /api/v1/assets`
- `GET /api/v1/assets/{asset_id}`
- `GET /api/v1/assets/{asset_id}/download`

## Vercel + FastAPI 部署注意事项

### 前端

前端是标准 Next.js App Router 项目，可直接部署到 Vercel。

Vercel 需要设置：

- `NEXT_PUBLIC_API_URL=https://your-fastapi-domain.com`

### 后端

FastAPI 这个项目**不建议直接部署成 Vercel Serverless Function**，原因是：

- 需要长时间背景任务
- 需要 FFmpeg
- 需要本地文件输出
- 需要 SQLite / 本地 storage

建议部署到：

- Railway
- Render
- Fly.io
- Docker VM / VPS

后端部署时要补上：

- `FAL_KEY`
- `PUBLIC_API_BASE_URL`
- `FRONTEND_APP_URL`
- `APP_SECRET`
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- 持久化磁盘或改接 S3 / R2

### 若要正式上云，建议下一步

1. 将 SQLite 改为 Postgres
2. 将本地 storage 改为 S3 / R2
3. 将单机 worker 改为 Redis Queue / Celery / Dramatiq
4. 将 YouTube token 与发布记录迁移到正式数据库

## fal.ai 备注

当前默认提供两个 `fal.ai` 图片转视频模型选择：

- `fal_wan_v22_5b`
- `fal_wan_pro`

本项目的 `fal.ai` 任务提交流程依循官方 queue 模式与现有 n8n workflow 使用方式设计：

- [Wan v2.2 5B API](https://fal.ai/models/fal-ai/wan/v2.2-5b/image-to-video/api)
- [fal queue client docs](https://docs.fal.ai/api-reference/client-libraries/javascript/queue)

## YouTube 绑定与发布设置

本项目的 YouTube 流程对齐你提供的 n8n workflow：

1. 先用 Google OAuth 绑定 YouTube 频道
2. 获取当前登录用户的频道信息
3. 以 `videos.insert` 的 resumable upload 方式上传最终视频

请先在 Google Cloud Console 完成：

1. 启用 **YouTube Data API v3**
2. 创建 **OAuth 2.0 Client ID**
3. 应用类型请选择 **Web application**
4. 将后端 callback 加入 Authorized redirect URIs，例如：
   - `http://127.0.0.1:8000/api/v1/youtube/callback`
   - `https://your-fastapi-domain.com/api/v1/youtube/callback`

当前后端使用的 scope：

- `https://www.googleapis.com/auth/youtube.upload`
- `https://www.googleapis.com/auth/youtube.readonly`

YouTube 官方参考：

- [YouTube Data API OAuth 概念](https://developers.google.com/youtube/v3/guides/authentication)
- [channels.list（mine=true）](https://developers.google.com/youtube/v3/guides/implementation/channels)
- [videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert)
