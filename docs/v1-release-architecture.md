# LoFi Video Studio V1 正式发布系统架构

更新时间：2026-05-08

## 1. 文档目标

这份文档用于把当前 Web App 梳理成可正式发布的第一版产品架构，方便产品、设计和工程师共同评估。

它重点回答：

- 当前系统已经具备哪些能力
- 第一版正式发布应该采用什么架构
- 哪些模块可以保留，哪些必须重构
- 上线前有哪些必须完成的工程任务
- 后续如何从单人工作台演进成成熟 SaaS

## 2. V1 产品定位

V1 不建议定位成完整多租户 SaaS，而应该定位成：

**面向内容创作者的 LoFi / Ambient 长视频生成工作台。**

核心价值是把一条内容生产链路产品化：

1. 上传音频素材
2. 选择循环次数与输出比例
3. 上传图片生成短片，或上传本地短片
4. 自动 loop / 拼接成长视频
5. 下载最终视频
6. 可选发布到指定 YouTube 频道

V1 的关键目标不是“功能很多”，而是“这条链路稳定、清楚、可恢复、不会误操作”。

## 3. 当前系统现状

### 3.1 技术栈

前端：

- Next.js 14 App Router
- React 18
- 自定义 CSS
- `fetch` 调用 FastAPI

后端：

- FastAPI
- SQLAlchemy
- SQLite
- 本地文件存储
- FFmpeg / FFprobe
- 后端内置线程 worker

外部服务：

- fal.ai：图片转视频
- Google OAuth：YouTube 账号绑定
- YouTube Data API v3：视频发布

### 3.2 当前核心模块

```text
frontend
├─ /                  首页主题入口
├─ /create            创建任务
├─ /jobs              任务列表与状态统计
├─ /jobs/[id]         任务详情与发布操作
├─ /jobs/[id]/logs    任务日志
├─ /youtube           YouTube 频道绑定
└─ /settings          API Key 与集成设置

backend
├─ uploads            音频 / 图片 / 视频上传
├─ assets             素材读取与下载
├─ video_models       fal.ai 模型列表
├─ jobs               任务创建、查询、删除、重试、发布
├─ youtube            OAuth 绑定与频道管理
└─ settings           fal.ai Key 等本地设置
```

### 3.3 当前数据模型

主要表：

- `assets`：音频、图片、视频、生成文件
- `generation_jobs`：视频生成任务
- `job_audio_assets`：任务与音频素材的顺序关联
- `job_events`：任务事件日志
- `youtube_accounts`：已绑定 YouTube 频道与 token
- `youtube_publications`：YouTube 发布记录
- `app_settings`：本地配置，例如 fal.ai API Key

当前模型已经足够支撑单用户 V1，但不适合直接支撑多人 SaaS。

## 4. 当前业务流程

```mermaid
flowchart TD
  A["用户进入首页"] --> B["选择主题"]
  B --> C["创建任务"]
  C --> D["上传一段或多段音频"]
  D --> E["设置循环次数"]
  E --> F{"视频来源"}
  F --> G["上传图片 + 选择 fal.ai 模型"]
  F --> H["上传本地短片"]
  G --> I["选择输出比例"]
  H --> I
  I --> J["提交任务"]
  J --> K["后台 worker 处理"]
  K --> L["拼接音频"]
  L --> M{"图片模式?"}
  M -->|是| N["调用 fal.ai 生成短片"]
  M -->|否| O["整理本地短片比例"]
  N --> P["下载短片"]
  O --> Q["FFmpeg loop + 合成长视频"]
  P --> Q
  Q --> R["生成最终视频"]
  R --> S["预览 / 下载"]
  S --> T{"是否发布 YouTube"}
  T -->|是| U["选择已绑定频道"]
  U --> V["后台 resumable upload"]
  V --> W["YouTube 处理完成"]
  T -->|否| X["任务结束"]
```

## 5. V1 推荐系统架构

### 5.1 发布版架构原则

V1 应该遵守这几个原则：

- 前后端分离，前端部署到 Vercel。
- 后端不能部署为 Serverless，因为需要 FFmpeg、长任务和持久化文件。
- 任务处理必须可恢复，不能因为刷新页面或短暂网络失败丢任务。
- 文件、数据库、token 必须持久化，不能依赖临时目录。
- 用户操作必须有明确状态和防误操作保护。

### 5.2 推荐部署拓扑

```mermaid
flowchart LR
  U["Browser"] --> V["Vercel Next.js Frontend"]
  V --> API["FastAPI Backend"]
  API --> DB["Postgres"]
  API --> OBJ["S3 / Cloudflare R2"]
  API --> Q["Redis Queue"]
  Q --> W["Worker Service"]
  W --> FFMPEG["FFmpeg Runtime"]
  W --> FAL["fal.ai"]
  API --> YT["Google OAuth / YouTube API"]
  W --> YT
```

### 5.3 V1 最小可上线架构

如果希望尽快发布，可以分两档：

#### A. 快速发布版

适合小范围内测。

- 前端：Vercel
- 后端：Railway / Render / Fly.io / VPS
- 数据库：Postgres
- 文件：挂载持久化磁盘
- Worker：仍使用 FastAPI 内置线程 worker
- 适用范围：少量用户、低并发、验证 PMF

#### B. 稳定发布版

适合公开给第一批真实用户。

- 前端：Vercel
- 后端 API：FastAPI 独立服务
- Worker：独立 worker 进程
- Queue：Redis + RQ / Dramatiq / Celery
- 数据库：Postgres
- 文件：S3 / Cloudflare R2
- 日志：结构化日志 + 错误追踪
- 适用范围：公开试用、可控增长

建议第一版正式发布至少达到 B 的 70%，尤其是 Postgres、对象存储、独立 worker。

## 6. 模块边界设计

### 6.1 Frontend

职责：

- 任务创建
- 素材上传
- 状态轮询
- 任务列表与详情
- YouTube 账号绑定入口
- 设置页
- 错误提示与防误操作

不应该承担：

- 文件合成
- OAuth token 保存
- 长任务状态推断
- 模型 API 调用

### 6.2 FastAPI API Server

职责：

- 用户请求入口
- 参数校验
- 数据库读写
- 生成任务入队
- YouTube OAuth callback
- 提供下载 / 预览 URL

不建议长期承担：

- 长时间 FFmpeg 合成
- fal.ai 长轮询
- YouTube 大文件上传

### 6.3 Worker

职责：

- 音频拼接
- 图片比例标准化
- 本地短片标准化
- fal.ai 任务提交与轮询
- 文件下载
- FFmpeg 合成长视频
- YouTube resumable upload
- 写入任务日志

V1 稳定版中，worker 应该从 FastAPI 进程中拆出来。

### 6.4 Storage

当前是本地目录：

- `storage/uploads`
- `storage/generated`
- `storage/work`

正式发布建议：

- 原始上传文件放对象存储
- 生成结果放对象存储
- 临时工作文件可放 worker 本地磁盘
- 数据库只保存文件 metadata 与 URL，不保存大文件

### 6.5 Database

当前 SQLite 适合本地开发，但正式发布建议换 Postgres。

原因：

- SQLite 不适合多进程 worker
- 长任务并发时容易遇到锁
- 后续用户、订单、额度、日志都需要更可靠的数据库

## 7. V1 上线前必须完成项

### 7.1 工程稳定性

- 将 SQLite 切换为 Postgres。
- 引入 Alembic migration，替代当前 runtime migration。
- 将 worker 从 FastAPI 进程拆出，至少支持单独启动。
- 任务状态增加更明确的阶段枚举，避免前端直接依赖字符串。
- 文件上传大小、类型、时长限制需要后端强校验。
- 增加文件清理策略，避免生成文件无限占满磁盘。
- 任务删除需要同时清理未被引用的文件。

### 7.2 媒体处理

- 合成长视频前预估耗时、输出大小和费用。
- 长视频合成需要提供进度，至少按阶段显示。
- 支持取消等待中的任务。
- 对 1 小时以上视频，优先使用流式 / 分段合成策略。
- 对最终输出统一 H.264 + AAC + MP4，提升 YouTube 兼容性。

### 7.3 YouTube 发布

- OAuth client 必须使用正式域名 callback。
- 用户不需要自己配置 Authorized redirect URI，只需要产品方在 Google Cloud 设置一次。
- YouTube token 必须加密存储。
- 发布前增加二次确认，显示频道、标题、隐私状态、文件大小。
- 发布状态要区分：
  - 本地上传中
  - YouTube 已接收
  - YouTube 处理中
  - 已公开 / 私密可访问
  - 失败可重试

### 7.4 前端产品体验

- 首页只保留主题入口，不放说明性文字。
- 创建页保持三步式：音频、画面、输出。
- 任务列表成为主要工作台，显示状态统计和操作入口。
- 任务详情只展示单任务素材、输出与发布设置。
- 日志放在单独日志页。
- 所有危险操作都需要确认弹窗。
- API Key / YouTube / 模型配置统一放到设置页。

### 7.5 安全与配置

- 禁止在前端暴露后端私密 Key。
- fal.ai Key 如果允许用户自填，需要明确是本地工作台模式还是 SaaS 模式。
- Google client secret 不得提交仓库。
- 所有 secret 通过部署平台环境变量配置。
- CORS 不能长期使用 `allow_origins=["*"]`。
- 下载链接最好增加短期签名 URL。

## 8. 建议的 V1 页面结构

```text
/
  主题入口
  - LoFi 音乐
  - Ambient 环境音乐
  - Meditation 冥想音乐

/create
  创建任务
  - Step 1 音频
  - Step 2 画面
  - Step 3 输出

/jobs
  任务工作台
  - 状态统计
  - 搜索筛选
  - 任务列表
  - 删除 / 详情 / 日志

/jobs/[id]
  任务详情
  - 素材
  - 输出文件
  - 下载
  - 重新合成
  - YouTube 发布设置

/jobs/[id]/logs
  事件日志

/youtube
  已绑定频道列表
  - 添加账号
  - 重新连接
  - 移除

/settings
  设置
  - fal.ai API Key
  - 后端连接状态
  - YouTube OAuth 配置状态
  - 模型列表
```

## 9. API 架构建议

当前 API 可以继续沿用 `/api/v1`，但建议正式整理成下面结构：

```text
GET    /api/v1/health

POST   /api/v1/uploads/audio
POST   /api/v1/uploads/image
POST   /api/v1/uploads/video

GET    /api/v1/assets/{id}
GET    /api/v1/assets/{id}/download

GET    /api/v1/models/video

POST   /api/v1/jobs
GET    /api/v1/jobs
GET    /api/v1/jobs/{id}
DELETE /api/v1/jobs/{id}
POST   /api/v1/jobs/{id}/retry
POST   /api/v1/jobs/{id}/cancel
POST   /api/v1/jobs/{id}/rerun-finalize
GET    /api/v1/jobs/{id}/events

GET    /api/v1/youtube/accounts
GET    /api/v1/youtube/connect
GET    /api/v1/youtube/callback
DELETE /api/v1/youtube/accounts/{id}
POST   /api/v1/jobs/{id}/publish/youtube
POST   /api/v1/jobs/{id}/retry-publish

GET    /api/v1/settings/integrations
PUT    /api/v1/settings/fal-key
```

V1 上线前建议新增：

- `POST /api/v1/jobs/{id}/cancel`
- `GET /api/v1/jobs/{id}/estimate`
- `GET /api/v1/system/capabilities`

## 10. 第一版发布路线图

### Milestone 1：稳定内测版

目标：让 3-5 个真实用户能完成完整链路。

必须完成：

- 保持当前单用户模式
- 修复 UI 显示稳定性
- 完成比例选择、模型费用显示、预估时间显示
- 上传视频后有明确预览
- YouTube 频道选择和发布状态清楚
- 任务删除、重试、日志可用
- README 和部署说明完整

可以暂缓：

- 登录
- 支付
- 多用户隔离
- 订阅

### Milestone 2：公开 Alpha

目标：可以开放给小范围外部用户。

必须完成：

- Postgres
- 对象存储
- 独立 worker
- token 加密
- 任务取消
- 文件大小和时长限制
- 生产环境 OAuth
- 错误追踪

### Milestone 3：SaaS 化

目标：支持多人使用和商业化。

必须完成：

- 用户系统
- 项目 / workspace 隔离
- 用户素材隔离
- 用量统计
- 额度管理
- Stripe 订阅
- 管理后台
- 队列并发控制

## 11. 当前代码建议保留与重构

### 可以保留

- 当前前后端分离结构
- FastAPI router / service 分层
- `Asset` / `GenerationJob` / `JobEvent` 基本模型
- fal.ai 模型抽象
- YouTube resumable upload 思路
- 三步式创建任务页面
- 任务详情和日志分离

### 需要重构

- SQLite runtime migration 改 Alembic
- 内置线程 worker 改独立 worker
- 本地 storage 抽象成 storage provider
- YouTube token 加密
- CORS 和 secret 管理
- CSS 建议进一步模块化，避免全局样式互相覆盖
- 错误返回格式统一

### 暂不建议做

- 一开始就做完整权限系统
- 一开始就做复杂团队协作
- 一开始就做太多视频主题
- 一开始就接太多模型供应商
- 一开始就做移动端复杂编辑器

## 12. 推荐的正式发布判断标准

达到下面标准，可以考虑 V1 正式发布：

- 用户能在 10 分钟内理解如何创建一个任务。
- 1 小时以内视频生成成功率稳定。
- 失败任务能明确知道失败原因并重试。
- YouTube 发布不会重复发布同一个任务。
- 页面刷新不会中断任务。
- 服务器重启后 running 任务能恢复或重排。
- 所有 secret 不出现在前端和仓库。
- 至少有 3 个真实频道成功发布过视频。
- 有清晰的费用预估和时间预估。

## 13. 推荐下一步执行顺序

1. 固化 V1 产品边界：单用户内测版还是公开 Alpha。
2. 整理页面信息架构，先完成 UI 稳定性。
3. 引入 Postgres 和 Alembic。
4. 抽象 Storage Provider，先兼容本地，再接 S3/R2。
5. 拆分 worker，保留当前处理逻辑。
6. 增加任务取消、预估、文件限制。
7. 加密 YouTube token 和用户 API Key。
8. 配置正式部署域名和 Google OAuth。
9. 做 3-5 个真实用户的试运行。
10. 根据失败率、生成耗时、YouTube 上传成功率决定是否公开发布。

## 14. 一句话结论

当前项目已经不是原型，而是一个可内测的单用户内容生产工作台。要变成第一版正式 Web App，最重要的不是继续堆功能，而是把任务系统、文件存储、数据库、worker 和 OAuth 安全补到生产可承受的程度。
