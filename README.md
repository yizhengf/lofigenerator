# LoFi 影片工作台

一個前後端分離的 LoFi 影片生成工具，依照你提供的 n8n workflow 核心邏輯改寫成 Web App：

- 前端上傳一段或多段音訊
- 設定循環次數，決定最終影片總時長
- 上傳圖片作為主視覺，或直接上傳本地短片
- 使用 `fal.ai` 的圖片轉影片模型生成短片，或使用本地短片直接 loop
- 由後端用 FFmpeg 將短片延展到音訊長度
- 輸出可預覽、可下載的最終影片
- 綁定 YouTube 頻道並將最終影片排入自動發布

## 專案結構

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

- 多段音訊上傳與排序式拼接
- 音訊循環次數設定
- 圖片上傳
- 本地短片上傳
- `fal.ai` 模型選擇
- 背景任務佇列與狀態輪詢
- 最終影片預覽與下載
- YouTube OAuth 綁定頁
- YouTube 頻道資訊讀取
- 任務詳情頁直接排入 YouTube 發布

### 目前預留，尚未實作

- 多使用者、登入、訂閱、權限管理
- 雲端物件儲存（目前為本機磁碟）
- YouTube 封面自動上傳

## 後端環境變數

請在 `backend/` 內建立 `.env`，可參考 `.env.example`：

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

## 前端環境變數

請在 `frontend/` 內建立 `.env.local`，可參考 `.env.example`：

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

## 本地開發方式

### 1. 啟動後端

需求：

- Python 3.9+
- FFmpeg / FFprobe

安裝與執行：

```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

後端提供：

- REST API
- SQLite 資料庫
- 本機檔案儲存
- 背景 worker

### 2. 啟動前端

需求：

- Node.js 18+

安裝與執行：

```bash
cd frontend
npm install
npm run dev
```

預設網址：

- 前端：[http://127.0.0.1:3000](http://127.0.0.1:3000)
- 後端：[http://127.0.0.1:8000](http://127.0.0.1:8000)
- Swagger 文件：[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

## 使用流程

1. 在首頁上傳一段或多段音訊
2. 設定循環次數
3. 上傳主視覺圖片
4. 二選一：
   - 圖片生成模式：填寫影片提示詞並選擇 `fal.ai` 模型
   - 本地短片模式：直接上傳一支本地短片
5. 選擇畫面比例
6. 建立任務
7. 等待系統：
   - 拼接音訊
   - 圖片模式：送出 fal.ai 任務並下載短片
   - 本地短片模式：整理比例並使用上傳短片
   - 以 FFmpeg 輸出最終長影片
8. 在任務詳情頁預覽與下載
9. 若要發布到 YouTube：
   - 先到 `/youtube` 完成頻道綁定
   - 回到任務詳情頁填寫 YouTube 標題、描述、標籤與隱私設定
   - 按下「發布到 YouTube」，系統會交給背景 worker 上傳

## API 重點

### 上傳

- `POST /api/v1/uploads/audio`
- `POST /api/v1/uploads/image`
- `POST /api/v1/uploads/video`

### 模型

- `GET /api/v1/models/video`

### 任務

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

### 檔案

- `GET /api/v1/assets`
- `GET /api/v1/assets/{asset_id}`
- `GET /api/v1/assets/{asset_id}/download`

## Vercel + FastAPI 部署注意事項

### 前端

前端是標準 Next.js App Router 專案，可直接部署到 Vercel。

Vercel 需要設定：

- `NEXT_PUBLIC_API_URL=https://your-fastapi-domain.com`

### 後端

FastAPI 這個專案**不建議直接部署成 Vercel Serverless Function**，原因是：

- 需要長時間背景任務
- 需要 FFmpeg
- 需要本機檔案輸出
- 需要 SQLite / 本機 storage

建議部署到：

- Railway
- Render
- Fly.io
- Docker VM / VPS

後端部署時要補上：

- `FAL_KEY`
- `PUBLIC_API_BASE_URL`
- `FRONTEND_APP_URL`
- `APP_SECRET`
- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- 持久化磁碟或改接 S3 / R2

### 若要正式上雲，建議下一步

1. 將 SQLite 改為 Postgres
2. 將本機 storage 改為 S3 / R2
3. 將單機 worker 改為 Redis Queue / Celery / Dramatiq
4. 將 YouTube token 與發布紀錄搬到正式資料庫

## fal.ai 備註

目前預設提供兩個 `fal.ai` 圖片轉影片模型選擇：

- `fal_wan_v22_5b`
- `fal_wan_pro`

本專案的 `fal.ai` 任務提交流程依循官方 queue 模式與現有 n8n workflow 使用方式設計：

- [Wan v2.2 5B API](https://fal.ai/models/fal-ai/wan/v2.2-5b/image-to-video/api)
- [fal queue client docs](https://docs.fal.ai/api-reference/client-libraries/javascript/queue)

## YouTube 綁定與發布設定

本專案的 YouTube 流程對齊你提供的 n8n workflow：

1. 先用 Google OAuth 綁定 YouTube 頻道
2. 取得目前登入使用者的頻道資訊
3. 以 `videos.insert` 的 resumable upload 方式上傳最終影片

請先在 Google Cloud Console 完成：

1. 啟用 **YouTube Data API v3**
2. 建立 **OAuth 2.0 Client ID**
3. 應用類型請選 **Web application**
4. 將後端 callback 加入 Authorized redirect URIs，例如：
   - `http://127.0.0.1:8000/api/v1/youtube/callback`
   - `https://your-fastapi-domain.com/api/v1/youtube/callback`

目前後端使用的 scope：

- `https://www.googleapis.com/auth/youtube.upload`
- `https://www.googleapis.com/auth/youtube.readonly`

YouTube 官方參考：

- [YouTube Data API OAuth 概念](https://developers.google.com/youtube/v3/guides/authentication)
- [channels.list（mine=true）](https://developers.google.com/youtube/v3/guides/implementation/channels)
- [videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert)
