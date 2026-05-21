# Product Hunt Alpha 发布检查清单

更新时间：2026-05-08

## 1. 发布目标

本次 Product Hunt 发布建议定位为：

**公开 Alpha 测试，而不是完整 SaaS 正式商业发布。**

目标是验证：

- 陌生用户是否能快速理解产品价值
- 创作者是否愿意上传音频并创建任务
- 视频生成链路是否足够稳定
- YouTube 自动发布是否有真实需求
- 哪些功能会阻碍首次使用

不建议用本次发布验证：

- 完整订阅收入
- 团队协作
- 大规模并发
- 完整多租户 SaaS 能力

## 2. Product Hunt 页面准备

### 2.1 基础信息

- [ ] 确定产品名称，例如 `LoFi Video Studio` 或 `LoFi Generator`
- [ ] 准备一句 60 字以内 tagline
- [ ] 准备一句 short description
- [ ] 准备 2-3 段产品说明文案
- [ ] 准备 maker first comment
- [ ] 准备产品官网链接
- [ ] 给官网链接加 UTM 参数

### 2.2 推荐定位文案

Tagline 候选：

- `Turn music into long LoFi videos for YouTube`
- `Create long LoFi videos from audio and one image`
- `Generate ambient music videos ready for YouTube`

一句话说明候选：

- `Upload audio, add an image or short clip, and generate a long LoFi video ready to download or publish to YouTube.`
- `A focused video workstation for creators making LoFi, ambient, meditation, and long-form music videos.`

Maker first comment 结构：

```text
Hey Product Hunt,

I built LoFi Video Studio because creating long music videos for YouTube is still surprisingly manual.

The current Alpha lets you:
- upload one or more audio files
- upload an image or local short clip
- generate / loop video to match the audio duration
- download the final video
- optionally publish it to a connected YouTube channel

This is an early Alpha, so I’m especially looking for feedback from music creators, ambience channel owners, and people who publish long-form background videos.

I’d love to know:
- where the flow feels confusing
- what video length you actually need
- whether YouTube auto-upload is useful
- which models or styles you want next

Thanks for checking it out.
```

## 3. 视觉素材准备

### 3.1 Product Hunt 图片

- [ ] 产品 icon / thumbnail
- [ ] Gallery 图 1：首页主题入口
- [ ] Gallery 图 2：创建任务三步流程
- [ ] Gallery 图 3：比例、模型、费用预估
- [ ] Gallery 图 4：任务列表与进度
- [ ] Gallery 图 5：最终视频预览与下载
- [ ] Gallery 图 6：YouTube 频道选择与发布

### 3.2 Demo 视频

- [ ] 准备 30-60 秒 demo 视频
- [ ] Demo 展示从上传音频到生成任务
- [ ] Demo 展示任务状态变化
- [ ] Demo 展示最终视频预览
- [ ] Demo 展示 YouTube 发布入口
- [ ] 视频开头 5 秒内讲清楚产品价值

### 3.3 官网素材

- [ ] 首页 hero 截图
- [ ] 一个真实生成的视频样例
- [ ] 生成前后对比
- [ ] FAQ 区块
- [ ] Alpha 反馈入口

## 4. 产品功能检查

### 4.1 首页

- [ ] 首页只保留主题选择，不放过多说明文字
- [ ] 用户能一眼看懂这是视频生成工作台
- [ ] 默认主题为 LoFi 音乐
- [ ] 首页 CTA 明确进入创建任务
- [ ] 移动端不出现布局错位

### 4.2 创建任务

- [ ] Step 1 音频上传稳定
- [ ] 支持上传一段或多段音频
- [ ] 上传后显示文件名与时长
- [ ] 可以移除已上传音频
- [ ] 循环次数清楚可调整
- [ ] Step 2 可选择图片生成短片或上传本地短片
- [ ] 上传图片后有预览
- [ ] 上传本地短片后有预览
- [ ] 输出比例可在生成前选择
- [ ] 只显示后端支持的比例：`16:9`、`9:16`、`1:1`
- [ ] Step 3 显示模型选择
- [ ] Step 3 显示预计模型费用
- [ ] Step 3 显示预计输出时长
- [ ] 提交前可以看懂本次任务摘要

### 4.3 任务列表

- [ ] 显示所有任务
- [ ] 显示任务状态统计
- [ ] 支持按状态筛选
- [ ] 支持搜索任务
- [ ] 显示当前阶段
- [ ] 显示输出比例
- [ ] 显示预计 / 实际时长
- [ ] 任务卡片不会挤压或错位
- [ ] 任务列表不会因为日志太多而卡顿

### 4.4 任务详情

- [ ] 显示音频素材
- [ ] 显示图片或本地短片素材
- [ ] 显示生成短片
- [ ] 显示最终视频
- [ ] 最终视频可预览
- [ ] 最终视频可下载
- [ ] 失败时显示错误原因
- [ ] 失败任务可以重试
- [ ] 已完成任务可以重新合成最终视频
- [ ] 删除任务前有确认弹窗

### 4.5 日志页面

- [ ] 日志在独立页面展示
- [ ] 日志按时间排序
- [ ] 日志包含阶段、信息、错误等级
- [ ] 不在任务详情主页面堆大量日志

### 4.6 YouTube

- [ ] YouTube 页面只显示频道列表和操作
- [ ] 支持添加 YouTube 账号
- [ ] 点击添加账号会跳转 Google OAuth
- [ ] 支持绑定不同 Google 账号下的不同频道
- [ ] 频道头像正常显示或有 fallback
- [ ] 任务发布时可以选择频道
- [ ] 发布前显示频道、标题、隐私状态
- [ ] 发布前有二次确认
- [ ] 已发布任务不允许重复发布
- [ ] 上传失败可以重试
- [ ] YouTube processing / pending 状态解释清楚

### 4.7 设置页

- [ ] 可以填写 fal.ai API Key
- [ ] 保存后显示已配置状态
- [ ] 不在前端明文展示完整 API Key
- [ ] YouTube OAuth 配置状态可见
- [ ] 后端连接状态可见

## 5. 后端与任务系统检查

### 5.1 API

- [ ] `/health` 正常
- [ ] 所有 `/api/v1` 接口有明确错误返回
- [ ] 上传接口限制文件类型
- [ ] 上传接口限制文件大小
- [ ] 创建任务参数校验完整
- [ ] 删除任务不会删除仍被引用的素材
- [ ] CORS 不使用无限制 `*` 用于正式生产

### 5.2 Worker

- [ ] 页面刷新不会中断任务
- [ ] 服务重启后 running 任务可以恢复或重排
- [ ] fal.ai 超时后任务进入失败状态
- [ ] YouTube 上传失败后不会重复发布
- [ ] YouTube 连接失败支持自动重试
- [ ] 长视频合成期间状态持续更新
- [ ] 任务完成后最终视频 asset 正确写入数据库

### 5.3 媒体处理

- [ ] FFmpeg 已安装在生产环境
- [ ] FFprobe 已安装在生产环境
- [ ] 输出视频统一为 MP4
- [ ] 视频编码为 H.264
- [ ] 音频编码为 AAC
- [ ] 支持 `16:9`
- [ ] 支持 `9:16`
- [ ] 支持 `1:1`
- [ ] 1 小时视频测试通过
- [ ] 2 小时视频测试通过
- [ ] 8 小时视频有明确风险提示或暂不开放

## 6. 部署检查

### 6.1 前端

- [ ] 部署到 Vercel
- [ ] 设置 `NEXT_PUBLIC_API_URL`
- [ ] 生产环境页面无白屏
- [ ] 静态资源加载正常
- [ ] 移动端可访问
- [ ] Product Hunt 链接指向正式域名

### 6.2 后端

- [ ] 部署到 Railway / Render / Fly.io / VPS
- [ ] 配置 `PUBLIC_API_BASE_URL`
- [ ] 配置 `FRONTEND_APP_URL`
- [ ] 配置 `APP_SECRET`
- [ ] 配置 `FAL_KEY` 或允许用户自填
- [ ] 配置 `YOUTUBE_CLIENT_ID`
- [ ] 配置 `YOUTUBE_CLIENT_SECRET`
- [ ] 后端域名支持 HTTPS
- [ ] 后端有持久化磁盘或对象存储

### 6.3 数据库与文件

- [ ] 生产数据库使用 Postgres
- [ ] 已准备 migration 方案
- [ ] 生成文件不会存入临时目录
- [ ] 有文件清理策略
- [ ] 有备份策略

### 6.4 Google OAuth

- [ ] Google Cloud 启用 YouTube Data API v3
- [ ] OAuth consent screen 已配置
- [ ] Authorized redirect URI 使用正式后端域名
- [ ] 例如：`https://api.yourdomain.com/api/v1/youtube/callback`
- [ ] Product Hunt 用户不需要自己配置 Google Cloud
- [ ] 测试账号能成功绑定频道
- [ ] 测试账号能成功发布私密视频

## 7. 成本与风控

### 7.1 fal.ai 成本

- [ ] 明确是否使用平台 Key 还是用户自带 Key
- [ ] 如果使用平台 Key，需要设置每日生成次数限制
- [ ] 前端显示预计费用
- [ ] 后端记录每次模型调用
- [ ] 防止重复点击创建多个任务
- [ ] 失败任务重试要有次数限制

### 7.2 存储成本

- [ ] 限制上传文件大小
- [ ] 限制最终视频时长
- [ ] 自动清理临时工作文件
- [ ] Alpha 阶段明确保留文件多久

### 7.3 YouTube 风控

- [ ] 发布默认隐私建议为 `private` 或 `unlisted`
- [ ] 发布前必须确认频道
- [ ] 发布前必须确认标题
- [ ] 同一个任务发布成功后锁定重复发布
- [ ] 用户可以查看 YouTube 视频链接

## 8. 测试用例

### 8.1 必跑测试

- [ ] 只上传 1 段音频生成 16:9 视频
- [ ] 上传多段音频生成 16:9 视频
- [ ] 上传图片生成短片再合成长视频
- [ ] 上传本地短片直接 loop 成长视频
- [ ] 生成 9:16 视频
- [ ] 生成 1:1 视频
- [ ] 下载最终视频
- [ ] 发布私密视频到 YouTube
- [ ] YouTube 发布失败后重试
- [ ] 删除已完成任务
- [ ] 查看任务日志

### 8.2 压力边界测试

- [ ] 10 分钟视频
- [ ] 1 小时视频
- [ ] 2 小时视频
- [ ] 大文件上传
- [ ] 网络中断后重试
- [ ] 后端重启后任务恢复
- [ ] fal.ai Key 缺失
- [ ] YouTube 未绑定
- [ ] YouTube token 过期后刷新

## 9. 数据指标

### 9.1 Product Hunt 当天必须记录

- [ ] Product Hunt 访问量
- [ ] 首页 CTA 点击数
- [ ] 创建任务开始数
- [ ] 音频上传人数
- [ ] 成功创建任务数
- [ ] 成功生成视频数
- [ ] 生成失败数
- [ ] 下载视频数
- [ ] YouTube 绑定人数
- [ ] YouTube 发布尝试数
- [ ] YouTube 发布成功数
- [ ] 用户反馈数量

### 9.2 PMF 早期信号

- [ ] 用户主动问是否支持更长视频
- [ ] 用户主动问是否支持批量生成
- [ ] 用户主动问是否支持更多风格
- [ ] 用户主动问价格
- [ ] 用户愿意绑定 YouTube
- [ ] 用户生成后下载并实际上传 / 发布
- [ ] 用户第二天回来继续用

## 10. 发布前 7 天计划

### D-7

- [ ] 确认产品定位与 tagline
- [ ] 确认发布目标：公开 Alpha
- [ ] 冻结核心功能范围

### D-6

- [ ] 完成正式部署
- [ ] 配置生产环境变量
- [ ] 配置 Google OAuth 正式 callback

### D-5

- [ ] 跑完整端到端测试
- [ ] 修复阻塞性 bug
- [ ] 生成 2-3 个 demo 视频

### D-4

- [ ] 准备 Product Hunt gallery 图片
- [ ] 准备 demo 视频
- [ ] 准备官网首页文案

### D-3

- [ ] 准备 first comment
- [ ] 准备 X / LinkedIn / 社群文案
- [ ] 设置 UTM

### D-2

- [ ] 邀请 3-5 个朋友试用
- [ ] 记录他们卡住的地方
- [ ] 修复最明显的 onboarding 问题

### D-1

- [ ] 最后跑一遍生成和发布
- [ ] 检查服务监控
- [ ] 确认成本限制
- [ ] 准备发布当天回复模板

## 11. 发布当天计划

- [ ] 太平洋时间 12:01 AM 左右发布
- [ ] 发布后立即写 maker comment
- [ ] 检查 Product Hunt 链接是否正确
- [ ] 检查官网是否正常
- [ ] 检查后端是否正常
- [ ] 检查第一个真实用户任务是否成功
- [ ] 每 30-60 分钟回复评论
- [ ] 收集 bug 和反馈
- [ ] 不在当天做大改版，只修阻塞问题

## 12. 发布后 7 天

- [ ] 汇总访问量和任务转化
- [ ] 汇总失败任务原因
- [ ] 汇总用户最常问的问题
- [ ] 标记最高优先级的 3 个产品改动
- [ ] 找 5 个真实用户做访谈
- [ ] 判断是否进入公开 Alpha 第二轮

## 13. Go / No-Go 判断

### 可以发布

- [ ] 至少 3 次完整生成测试成功
- [ ] 至少 1 次 YouTube 私密发布成功
- [ ] 用户不需要本地配置即可访问产品
- [ ] 失败任务不会卡死
- [ ] 生成成本有上限
- [ ] Product Hunt 素材准备完整

### 暂缓发布

- [ ] 页面仍经常白屏或 CSS 丢失
- [ ] 上传素材后无法确认是否成功
- [ ] 任务状态不可信
- [ ] YouTube 会重复发布
- [ ] fal.ai 成本无法控制
- [ ] 没有任何 demo 视频或截图

## 14. 一句话执行建议

先把发布目标定成 **Product Hunt Alpha Test**，用它验证真实需求和核心链路，不要一开始承诺完整 SaaS。只要用户能稳定生成、下载、发布一个视频，这次测试就有价值。
