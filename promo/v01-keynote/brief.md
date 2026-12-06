# Brief — v01-keynote

## 需求（inputs）

- 产品：叮咚（Dingdong）— Tauri v2 + Vue 3 的 HTTP(S) 代理抓包 / 拦截 / 重放安全测试桌面工具。
- 目标：45 秒产品推广片，16:9 · 1920×1080 · 30fps；交付 MP4 + 可编辑源码 + poster。
- 受众与渠道：开发者 / 安全测试工程师；官网、GitHub Release、B 站。
- 声音：无旁白；内置合成器 BGM（synth 档），自动母带 −14 LUFS。
- 文案：中文（`copy.js` 为唯一来源；改动后必须重跑 `make-cjk-subset.sh`）。

## 对标与方向（direction）

- **benchmark**：Apple 产品发布片（学：柔和白色舞台、单一强调色、真实产品英雄镜头、静→揭示→静的呼吸；不学：任何 Apple 品牌元素/产品界面）。
- **style**：`minimal-ui`（内置风格）为基底 + `dark-keynote` 的叙事语法改造为**白色舞台**：一屏一事、玻璃卡片承载真实截图、光扫、落版前静白。不采用 glass-material（暗场且含紫色）。
- **signals**：浮起玻璃卡片（磨砂 + 1px 高光描边 + 柔和投影）、真实截图连续推入（签名时刻 5.0s 同一张图从历史行推入 JSON 报文）、光带扫过。
- **翻掉的俗套**：居中大字、紫蓝渐变、四踩鼓点、每重拍 impact+crash、通用粒子爆炸、匀速平移幻灯片、所有元素同时淡入。
- **palette**：纸白 #F8FAFC / 墨 #111827 / 唯一强调亮蓝 #2563EB（#3B82F6 / #60A5FA / #38BDF8 仅作玻璃高光）。**禁色：紫 / 品红 / 橙**（由 `check-palette.mjs` 审计，真实截图内徽章与金色 logo 属品牌素材豁免）。
- **字体**：Inter（拉丁/数字，tabular-nums）+ Noto Sans SC 子集（中文），全部自托管 woff2。
- **camera**：全片 9 个切点均带速度（相机 Catmull-Rom 骨架 + 切点正弦速度凸包 whip）；每镜入画已在动（卡片 glide 入偏移）、出画 ease-in 加速；`--subframes 4` 产生真实运动模糊。**没有静止的切**。

## 结构（structure）

96 BPM × 18 小节 = 45.000s；切点（秒）：5.0 / 10.0 / 15.0 / 20.0 / 22.5 / 27.5 / 32.5 / 35.0 / 40.0。

| # | 镜头 | 素材 | 眉标 / 主标 |
|---|---|---|---|
| 1 | 0–5 抓包 | tutorial-capture.png 全图 | HTTP / HTTPS · 抓包 / 看见每一次请求 |
| 2 | 5–10 报文详情 | 同一张图推入 JSON 区 | 报文详情 / 每一次往返，都可读 |
| 3 | 10–15 拦截 | tutorial-intercept.png | 拦截 / 改一行，再放行 |
| 4 | 15–20 重放 | tutorial-repeater.png + 历史浮窗 | 重放 / 一次请求，无限重放 |
| 5 | 20–22.5 并发 | 抽象光柱 | 并发测试 / 并发，也要看得清 |
| 6 | 22.5–27.5 攻击 | tutorial-intruder.png | 攻击器 / § 模板，批量试探 |
| 7 | 27.5–32.5 过滤 | tutorial-filter.png 模态裁片 | 高级过滤 / 只留下你要的 |
| 8 | 32.5–35 工具箱 | 玻璃关键词 + 底栏长条 | 工具箱 / 还有一整套工具箱 |
| 9 | 35–40 快速开始 | tutorial-quickstart.png | 快速开始 / 一分钟，开始抓包 |
| 10 | 40–45 落版 | logo-ink.png | 叮咚 / HTTP(S) 安全测试工作台 · 开源 · 本地 · 跨平台 · v1.39.0 |

- 签名时刻：5.0s（不切图，从真实历史行连续推入 JSON 报文）。
- 落版：40.0s 白光扩散 + 蓝环扩散，39.375–40.0 静白。

## 交互演示（interactions）

- **光标**：白色箭头（深色描边 + 柔和投影），沿 `interactions.js` 的平滑路径移动，入场即动、带轻微手抖（noise 抖动）；淡入/淡出各 0.16–0.22s。
- **点击反馈**：按压缩放（×0.85，0.1s 衰减）+ 蓝色扩散环（7→46px，0.55s）+ 局部光晕；点击时刻与 `timeline.js` CUES 对齐。
- **点击局部放大**：截图内容以点击点为中心放大 5–6%（预压 0.15s → 保持 0.8s → 回落 0.4s），点击点保持不动。
- **报文编辑动效**：拦截页对请求行展示逐字录入 `GET /api/users.json?debug=1 HTTP/1.1`（`?debug=1` 以蓝色显示修改部分，光标闪烁）；高级过滤页状态码表达式逐字录入 `200`。
- **§ 插入标记**：攻击页点击「Add §」后，URL 与参数值处弹出蓝色 §（spring 落定）。
- 交互点击点：1.25s 选择请求行 / 11.25s 编辑请求行 / 13.75s 转发 / 16.875s 发送 / 23.75s Add § / 28.75s 状态码输入 / 30.0s 应用。

## 借鉴配方（video-shotcraft，Apache-2.0，仅借鉴编排/手法，白场化重写）

- `crash-zoom-punch` → 10.0s / 22.5s 切点急推（指数衰减 z 冲量）+ 轻曝光 + 速度线。
- 逐字标题（type/letterspace 系）→ 主标按字 spring 弹升 + 微旋转 + 眉标字距 10→3 收敛。
- `scan-bracket-sweep` → 开场卡四角取景括号自外收拢 + 2.2s 自上而下扫描带。
- SpeedBlur 思路 → 高速段沿相机速度反向的两层玻璃残影（`scene-kit.js`）+ 屏幕层速度线（`fx.js`）。
- `marker-underline` 系 → 落版「叮咚」逐字弹升 + 字距收敛 + 蓝色下划线扫出。
- 节拍脉冲 → 并发测试柱体随 16 分 tick 短促抬升（`beatPulse`）。

参考仓库仅用于研读配方（已克隆至 `tmp/reference/video-shotcraft`，不入库）；未复制其代码与素材。

## 声音（sound）

- F 大调带 Lydian 色彩、half-time、无四踩；和声 Fmaj9 → Dm9 → B♭maj7#11 → Csus4 → … → Fmaj9。
- 宽铺底 pad + 颤音琴 8 分琶音 + 极轻 kick（1/3 拍）+ 8 分 shaker + 低音 sub 铺底。
- 2 音动机「叮—咚」（F6→D6）在 0 / 5 / 20 / 35 / 40s 换音区变奏；结尾 43.75s 单音 F6。
- whoosh 峰值对准切点；39.375 起停鼓/琶音（静白），40.0 玻璃落版（bell F4 + sub F2 + 轻 impact）。

## 构建与验收（build）

```bash
# 依赖（一次性）
sh ~/.qoder/skills/motion-showreel/scripts/setup.sh
# 素材/字体同步（shared → 版本目录）
sh promo/scripts/sync-shared.sh promo/v01-keynote
http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890 sh promo/scripts/make-cjk-subset.sh promo/v01-keynote
# 正式构建（在 promo/v01-keynote 内）
sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4
# 契约与禁色审计
sh promo/scripts/audit.sh promo/v01-keynote
```

- 技术验收由 `build.sh` → `inspect.mjs qa` 判定：1920×1080 / 30fps / 45.000s / 音轨 / 无黑帧 / −14±1.5 LUFS / 真峰值 ≤−1 dBTP。
- `HOLDS=[]`（本片承诺无静止切）；`DROPS=[40]`（落版呼吸）。

## 约定与风险（gotchas）

- 文案只在 `copy.js`；改字后必须重跑中文字体子集，否则 `check-fonts` 失败、画面出现豆腐块。
- 截图有效放大 = 卡片绘制宽 / 源裁宽 × 相机 z，全片 ≤1.30（`check-motion` 断言）。
- 渲染器静态服务根 = 项目目录：`assets/`、`fonts/` 必须自包含（由 `sync-shared.sh` 复制）。
- 玻璃磨砂 = 背景低分辨率重采样 + blur，每帧一次；`--determinism` 必须通过。
- 版本号常量在 `copy.js`（当前 v1.39.0，与 `src/backend/tauri.conf.json` 一致）。
