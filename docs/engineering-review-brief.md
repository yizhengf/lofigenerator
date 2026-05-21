# LoFi Video Studio 工程评估说明

更新时间：2026-04-21

## 1. 文档目的

这份文档用于把当前产品的想法、实现路径、技术现状与待优化点整理给专业工程师做评估。

目标不是写成营销材料，而是回答下面几个问题：

- 这个产品当前到底解决什么问题
- 产品边界和 MVP 范围是什么
- 现有实现是怎么串起来的
- 当前代码和架构有哪些明显的工程性短板
- 如果要继续做成正式产品，应该优先改哪些地方

## 2. 产品背景与核心 Idea

### 2.1 初始来源

项目最初来自一组 n8n workflow。workflow 的核心思想不是做一个“通用视频平台”，而是把一条具体内容生产链路产品化：

1. 上传本地音频
2. 通过图片生成短视频片段，或直接上传本地短片
3. 按音频总时长把视频 loop / 拼接成长视频
4. 输出可下载的视频文件
5. 可选地绑定 YouTube 频道并直接发布

### 2.2 当前产品定位

当前更接近一个单人内容工作台，而不是完整 SaaS。

它解决的是一个具体场景：

- 为 LoFi / 氛围音乐 / 长时陪伴型内容快速制作长视频
- 优先支持“本地素材 + AI 5 秒短片 + 自动合成长片”这条生产流程
- 同时预留面向 YouTube 的一键发布能力

### 2.3 当前 MVP 定义

当前仓库里的 MVP 可以理解为：

- 单一工作台
- 无登录、无订阅、无权限系统
- 本地文件存储
- SQLite 本地数据库
- FastAPI 后端负责任务调度与媒体处理
- Next.js 前端负责素材上传、任务管理、YouTube 绑定与发布

换句话说，当前版本的重点是“把流程跑通”，不是“把多租户 SaaS 基础设施做完”。

## 3. 目标用户与使用场景

当前产品最适合这类用户：

- 想批量做 LoFi / 氛围音乐长视频的个人创作者
- 有本地音频素材，希望快速得到可上传到 YouTube 的长视频
- 想在一个工具内完成素材上传、合成、下载、发布

典型使用路径：

1. 进入首页选择主题
2. 新建任务
3. 上传一段或多段音频
4. 选择循环次数，确定最终时长
5. 选择视频来源模式
   - 图片生成短片
   - 上传本地短片
6. 选择画面比例与视频模型
7. 提交任务
8. 等待后台生成成片
9. 在任务详情查看素材、状态、日志与输出
10. 绑定 YouTube 频道并发起发布

## 4. 产品演进过程

当前代码是逐步迭代出来的，不是一次性按完整 PRD 搭建。

大致实现顺序如下：

### 阶段 A：先跑通本地生成链路

- 支持上传音频
- 支持上传图片
- 支持上传本地短片
- 支持按循环次数估算时长
- 支持合成长视频与下载

### 阶段 B：接入 AI 视频生成

- 对接 fal.ai 图片转视频模型
- 统一抽象视频模型配置
- 允许前端切换不同模型
- 显示模型预计费用

### 阶段 C：任务化与状态管理

- 引入 `GenerationJob`
- 引入后台 worker
- 引入任务事件日志
- 引入任务恢复、重试、重建成片等动作

### 阶段 D：接入 YouTube

- Google OAuth 绑定 YouTube 账号
- 存储多个频道账号
- 在任务详情里配置发布信息
- 后台执行 resumable upload
- 轮询 YouTube 处理状态

### 阶段 E：前端重构

- 首页、任务列表、任务详情、设置、YouTube 页面拆分
- 任务创建页改成三步式流程
- 增加删除任务、重试发布、重建成片等交互
- 增加前端设置页，允许填写 Fal API Key

## 5. 当前技术架构

## 5.1 技术栈

后端：

- FastAPI
- SQLAlchemy
- SQLite
- FFmpeg / FFprobe
- 自建后台线程 worker

前端：

- Next.js 14 App Router
- React 18
- 原生 fetch API
- 自定义 CSS

外部服务：

- fal.ai：图片转短视频
- Google OAuth + YouTube Data API v3：频道绑定与视频发布

## 5.2 部署假设

当前架构隐含的运行假设是：

- 前端可部署到 Vercel
- 后端不适合部署为 serverless
- 后端需要有：
  - 持久化磁盘
  - FFmpeg
  - 长时间后台任务能力

因此当前更适合部署到：

- Railway
- Render
- Fly.io
- 自己的 Docker VM / VPS

## 6. 当前系统结构

### 6.1 后端结构

目录：

```text
backend/app
├─ config.py
├─ database.py
├─ main.py
├─ models.py
├─ schemas.py
├─ routers/
│  ├─ assets.py
│  ├─ jobs.py
│  ├─ settings.py
│  ├─ uploads.py
│  ├─ video_models.py
│  └─ youtube.py
└─ services/
   ├─ app_settings.py
   ├─ fal_client.py
   ├─ job_runner.py
   ├─ media.py
   ├─ storage.py
   ├─ video_models.py
   └─ youtube.py
```

职责划分：

- `routers/`：暴露 REST API
- `services/media.py`：封装 FFmpeg 相关媒体处理
- `services/job_runner.py`：后台任务执行、事件记录、恢复逻辑
- `services/fal_client.py`：与 fal.ai queue API 通讯
- `services/youtube.py`：处理 OAuth、token 刷新、频道读取、视频上传
- `services/storage.py`：注册本地生成文件与存储目录
- `services/video_models.py`：统一管理可选视频模型

### 6.2 前端结构

目录：

```text
frontend/src
├─ app/
│  ├─ page.tsx
│  ├─ create/page.tsx
│  ├─ jobs/page.tsx
│  ├─ jobs/[id]/page.tsx
│  ├─ settings/page.tsx
│  └─ youtube/page.tsx
├─ components/
│  ├─ AppFrame.tsx
│  ├─ Dashboard.tsx
│  ├─ JobsBoard.tsx
│  ├─ JobInspector.tsx
│  ├─ YouTubeSettingsPanel.tsx
│  ├─ FalKeySettingsCard.tsx
│  └─ ConfirmActionDialog.tsx
├─ lib/
│  ├─ api.ts
│  ├─ progress.ts
│  ├─ time.ts
│  ├─ types.ts
│  └─ ui-format.ts
└─ styles/
   ├─ create.css
   └─ settings.css
```

页面职责：

- `/`：主题入口
- `/create`：创建任务，三步工作流
- `/jobs`：任务列表、筛选、状态统计
- `/jobs/[id]`：任务详情、素材、恢复动作、发布动作
- `/settings`：当前主要是 Fal API Key 设置
- `/youtube`：YouTube 账号绑定与管理

## 7. 关键数据模型

主要数据表定义在 [backend/app/models.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/models.py)。

### 7.1 `Asset`

用于统一表示上传或生成的素材：

- 音频
- 图片
- 视频

关键字段：

- `asset_type`
- `source_type`
- `file_path`
- `relative_url`
- `duration_seconds`
- `width`
- `height`

### 7.2 `GenerationJob`

核心任务实体。

关键字段：

- `input_mode`
- `status`
- `stage`
- `video_model_key`
- `prompt`
- `audio_loop_count`
- `target_duration_seconds`
- `image_asset_id`
- `source_video_asset_id`
- `soundtrack_asset_id`
- `clip_asset_id`
- `final_video_asset_id`
- `youtube_publish_requested`

### 7.3 `JobEvent`

任务事件日志，用于：

- 记录处理阶段
- 记录错误
- 提供前端任务日志页的数据来源

### 7.4 `YouTubeAccount`

已绑定的 YouTube 账号 / 频道信息。

当前支持存储：

- 频道 ID、标题、头像
- Google 账号邮箱 / 名称 / 头像
- access token / refresh token

### 7.5 `YouTubePublication`

表示一次任务与一次 YouTube 发布之间的关系。

关键字段：

- `youtube_account_id`
- `title`
- `description`
- `privacy_status`
- `status`
- `attempt_count`
- `youtube_video_id`

### 7.6 `AppSetting`

用于存储应用级配置，当前主要用于：

- 手动保存 Fal API Key

说明：

当前是“应用级别”设置，不是“用户级别”设置。  
这意味着它适合单用户或内部工具，不适合真正多租户 SaaS。

## 8. 核心业务流程

### 8.1 视频生成主流程

```mermaid
flowchart TD
    A["前端创建任务"] --> B["写入 GenerationJob"]
    B --> C["后台 worker 轮询 queued / retry_requested 任务"]
    C --> D["拼接音频并生成 soundtrack"]
    D --> E{"输入模式"}
    E -->|图片生成| F["标准化图片比例"]
    F --> G["调用 fal.ai 生成短片"]
    G --> H["下载 clip"]
    E -->|上传短片| I["标准化本地短片比例"]
    H --> J["循环 / 拼接 clip 到目标时长"]
    I --> J
    J --> K["FFmpeg 合成音频 + 视频"]
    K --> L["写入 final_video_asset"]
    L --> M["任务完成"]
```

### 8.2 YouTube 发布流程

```mermaid
flowchart TD
    A["前端点击绑定 YouTube"] --> B["后端生成 Google OAuth URL"]
    B --> C["用户完成 Google 授权"]
    C --> D["Google callback 到后端"]
    D --> E["后端交换 token"]
    E --> F["读取频道信息并 upsert YouTubeAccount"]
    F --> G["前端在任务详情页选择频道并提交发布"]
    G --> H["写入 / 更新 YouTubePublication"]
    H --> I["后台 worker 上传视频"]
    I --> J["轮询 YouTube processing 状态"]
    J --> K["published / failed"]
```

## 9. 当前后端接口概览

主要接口定义在：

- [backend/app/routers/jobs.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/routers/jobs.py)
- [backend/app/routers/uploads.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/routers/uploads.py)
- [backend/app/routers/settings.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/routers/settings.py)
- [backend/app/routers/youtube.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/routers/youtube.py)

关键 API：

- 上传：
  - `POST /api/v1/uploads/audio`
  - `POST /api/v1/uploads/image`
  - `POST /api/v1/uploads/video`
- 模型：
  - `GET /api/v1/models/video`
- 设置：
  - `GET /api/v1/settings/integrations`
  - `PUT /api/v1/settings/fal-key`
- 任务：
  - `GET /api/v1/jobs`
  - `POST /api/v1/jobs`
  - `GET /api/v1/jobs/{job_id}`
  - `DELETE /api/v1/jobs/{job_id}`
  - `POST /api/v1/jobs/{job_id}/retry`
  - `POST /api/v1/jobs/{job_id}/rerun-finalize`
  - `POST /api/v1/jobs/{job_id}/retry-publish`
  - `POST /api/v1/jobs/{job_id}/publish/youtube`
- YouTube：
  - `GET /api/v1/youtube/accounts`
  - `GET /api/v1/youtube/connect`
  - `GET /api/v1/youtube/callback`
  - `DELETE /api/v1/youtube/accounts/{account_id}`

## 10. 当前前端实现重点

前端 API 层集中在 [frontend/src/lib/api.ts](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/lib/api.ts)。

### 10.1 创建任务页

[frontend/src/components/Dashboard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/Dashboard.tsx)

已实现：

- 三步式任务创建流程
- 音频上传
- 图片上传
- 本地短片上传
- 视频模型选择
- 模型费用显示
- 输出比例选择
- 当前素材预览

### 10.2 任务列表页

[frontend/src/components/JobsBoard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/JobsBoard.tsx)

已实现：

- 任务统计
- 搜索与筛选
- 进度条显示
- 删除任务
- 重试生成 / 重建成片 / 重试发布

### 10.3 任务详情页

[frontend/src/components/JobInspector.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/JobInspector.tsx)

已实现：

- 概览 / 素材 / 发布三个标签页
- 当前进度
- 成片预览与下载
- 发布到 YouTube
- 任务恢复动作

### 10.4 YouTube 页面

[frontend/src/components/YouTubeSettingsPanel.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/YouTubeSettingsPanel.tsx)

已实现：

- 查看已连接频道
- 显示频道头像、邮箱、连接时间
- 添加账号
- 重新连接
- 移除账号

### 10.5 设置页

[frontend/src/components/FalKeySettingsCard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/FalKeySettingsCard.tsx)

已实现：

- 查看 Fal API Key 是否已配置
- 保存 / 替换 / 清空 Key

## 11. 当前实现中的工程取舍

这些设计大多是为了尽快跑通 MVP，而不是最终最佳实践。

### 11.1 SQLite + 本地文件

优点：

- 快速开发
- 本地运行简单

问题：

- 不适合多实例部署
- 不适合大规模任务与并发
- 文件管理、备份、清理都依赖单机磁盘

### 11.2 自建线程 worker

优点：

- 实现简单
- 部署成本低

问题：

- 与 Web 进程耦合
- 没有真正队列语义
- 任务重试、并发限制、故障恢复都比较脆弱

### 11.3 应用级 Fal Key

优点：

- 单用户工具体验简单

问题：

- 无法支持真正的用户隔离
- 无法让不同用户使用自己的 API Key

### 11.4 无登录系统

优点：

- MVP 成本低

问题：

- 无法区分数据归属
- 无法面向真实外部用户开放
- YouTube 账号、任务、API Key 无法绑定到具体用户

### 11.5 前端样式体系仍偏手工

当前 UI 已有明显整理，但仍然是：

- 自定义 CSS 为主
- 缺少统一 design tokens 文档
- 组件状态和布局规则分散在多个文件中

对于持续演进产品是可以工作的，但如果要交给团队多人维护，建议继续系统化。

## 12. 当前最值得工程师重点评估的地方

### P0：多用户与数据隔离

这是最大结构性问题。

当前系统默认单用户。  
如果目标是“上线给别人使用”，需要优先评估：

- 登录与鉴权方案
- 用户表、组织表、会话管理
- Asset / Job / YouTubeAccount / AppSetting 的归属关系
- API 权限控制

### P0：任务执行体系

建议评估是否要从“线程 worker”升级为真正任务队列：

- Celery
- Dramatiq
- RQ
- 或云端 job system

重点评估：

- 长视频合成耗时很长
- YouTube 上传是长时间 I/O
- fal.ai 轮询会占用 worker
- 当前恢复机制虽然可用，但不够强壮

### P0：存储层

建议迁移方向：

- SQLite -> Postgres
- 本地磁盘 -> S3 / R2 / GCS

原因：

- 方便多实例
- 方便持久化和备份
- 便于下载地址与权限控制

### P1：YouTube OAuth 产品化

当前逻辑已经可用，但面向真实用户上线时需要进一步评估：

- OAuth consent screen 发布与验证
- 回调域名与多环境管理
- token 加密存储
- 账号断连与失效恢复
- 多频道发布与默认频道机制

### P1：媒体处理性能

长视频合成是当前最容易成为瓶颈的部分。

建议工程师评估：

- 是否可以预先生成标准化片段并缓存
- FFmpeg 参数是否需要进一步优化
- 是否要分离“预处理 clip”和“最终 mux”阶段
- 是否支持更细粒度的进度回报

### P1：前端信息架构

当前已经从“单页堆满”改成多页面，但仍建议继续收敛：

- 首页是否应该只承担主题选择
- 创建页是否继续简化为更强引导式流程
- 任务详情与日志页的数据边界是否更明确
- 设置页是否要扩展成完整“集成中心”

## 13. 建议的下一阶段开发方向

如果目标是把产品推进到“可正式评估上线”的程度，建议优先顺序如下：

### 第一阶段：产品基础设施补齐

1. 用户系统与鉴权
2. 数据归属改造
3. Postgres 替换 SQLite
4. 对象存储替换本地磁盘

### 第二阶段：任务系统升级

1. 引入正式任务队列
2. 提供更细粒度进度状态
3. 优化失败恢复与幂等性
4. 优化长视频合成性能

### 第三阶段：面向外部用户的集成能力

1. YouTube OAuth 正式化
2. 用户级 API Key 管理
3. 发布历史与失败告警
4. 更好的日志与诊断信息

### 第四阶段：商业化与运营能力

1. 订阅 / 配额系统
2. 使用量统计
3. 后台管理
4. 引导与模板系统

## 14. 当前代码评估结论

如果从工程视角总结当前项目，可以给出这样的判断：

### 当前优点

- 业务链路已经完整闭环
- MVP 不是停留在 demo，而是“可实际跑通”
- 前后端职责基本清晰
- YouTube 绑定与发布已具备真实可用性
- 任务状态、日志、恢复动作这些关键环节已经具备雏形

### 当前主要风险

- 整体仍是单用户架构
- 存储和任务执行体系都依赖单机
- 媒体处理与上传链路在长时任务下的稳定性仍有风险
- 面向外部用户时，OAuth、密钥与数据隔离还不够产品化

### 一句话结论

这个项目已经是一个“跑通核心业务流程的 MVP 工具”，但还不是一个“可以放心开放给外部用户的大规模 SaaS 产品”。

如果交给专业工程师继续推进，最值得做的不是局部 UI 微调，而是先补齐：

- 用户系统
- 存储体系
- 任务队列
- 多租户配置与权限边界

## 15. 建议工程师评估时重点阅读的文件

后端：

- [backend/app/main.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/main.py)
- [backend/app/models.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/models.py)
- [backend/app/routers/jobs.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/routers/jobs.py)
- [backend/app/services/job_runner.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/services/job_runner.py)
- [backend/app/services/youtube.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/services/youtube.py)
- [backend/app/services/video_models.py](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/backend/app/services/video_models.py)

前端：

- [frontend/src/lib/api.ts](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/lib/api.ts)
- [frontend/src/components/Dashboard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/Dashboard.tsx)
- [frontend/src/components/JobsBoard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/JobsBoard.tsx)
- [frontend/src/components/JobInspector.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/JobInspector.tsx)
- [frontend/src/components/YouTubeSettingsPanel.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/YouTubeSettingsPanel.tsx)
- [frontend/src/components/FalKeySettingsCard.tsx](/Users/andy/Documents/SaaS%20Builder/projects/lofi-video-studio/frontend/src/components/FalKeySettingsCard.tsx)
