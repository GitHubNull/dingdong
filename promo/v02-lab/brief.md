# Brief — v02-lab《叮咚实验室》

## 需求（inputs）

- 产品：叮咚（Dingdong）— Tauri v2 + Vue 3 的 HTTP(S) 抓包 / 拦截 / 重放安全测试工作台；移动端 Flutter App（墨夜金钟）与桌面联动。
- 目标：120 秒产品推广片，16:9 · 1920×1080 · 30fps；交付 MP4 + 可编辑源码 + poster + 三尺寸封面。
- 受众与渠道：开发者 / 安全测试工程师；B 站、官网、GitHub Release。
- 声音：**中文 TTS 人声旁白 + 合成器配乐 + 音效**（edge-tts，仓库内 `promo/.venv`）；无外部音频素材。
- 叙事：以「发现行业痛点 → 解决痛点」为导向，一次次、层层推进——「七回合实验」，第 7 回合为手机入场与桌面联动高潮。
- 剧本编排：模仿 B 站科普整活（「立项做实验 → 分回合 → 结论盖章 → 升华」）的**结构语法**。
  **合规红线**：不出现任何真实 UP 主姓名 / 肖像 / 标志性原句；不虚构数据指标（无百分比）；痛点用工作流泛化（工具割裂、手工重复、手机难测），不点名贬低竞品；简介注明「实验叙事为原创风格致敬」。

## 对标与方向（direction）

- style：v01 白色玻璃舞台为「产品层」；新增**实验记录层**——网格实验纸、金色手绘标记（圈/箭头/下划线）、贴纸、砸章、计分牌、铃波。可参考 video-shotcraft 的 crash-zoom / 逐字标题 / SpeedBlur 手法（Canvas 重写，不复制代码）。
- 翻掉的俗套：居中大字发布会腔、紫蓝渐变、通用粒子、匀速幻灯片、无意义的四踩鼓点。
- palette：纸白舞台 + 应用蓝 `#2563EB`；**品牌金 `#C9A45C`/`#E8C97A` 仅限实验记录层**（贴纸描边/手绘标记/章/手机框/飞线），金面积 ≤2%/帧；橙/紫/品红仍禁（`check-palette.mjs` 金带豁免 H 32–46°、S 0.24–0.68、V 0.55–0.98）。
- 字体：Inter（拉丁/数字）+ Noto Sans SC 子集（按 `copy.js` 用字生成 400/600）+ JetBrains Mono 子集（指纹/报文）。
- camera：Catmull-Rom + 切点 whip + 入场已在动 + ease-in 出场；`--subframes 4` 出真实运动模糊；无静止切。

## 结构（structure）

96 BPM × 48 小节 = 120.000s；切点（秒）：12.5 / 17.5 / 30 / 42.5 / 55 / 70 / 82.5 / 95 / 102.5 / 112.5。

| # | 镜头 | 素材 | 内容 |
|---|---|---|---|
| 1 | 0–12.5 pain | 无截图 | 四张工具窗口 + 金手绘乱线 + 大问号；四连章「装代理/装证书/抓包/复制」+「这很离谱」 |
| 2 | 12.5–17.5 title | 无截图 | 「关于我决定把抓包做成实验这件事」+ 圈注「实验」+「立项批准」 |
| 3 | 17.5–30 capture | tutorial-capture + traffic + WebSocket 芯片 | 第 1 回合 抓包；结论 01 看得见 |
| 4 | 30–42.5 intercept | tutorial-intercept | 第 2 回合 拦截；逐字编辑 `?debug=1`；30 秒自动放行；结论 02 改得动 |
| 5 | 42.5–55 repeater | tutorial-repeater + 历史浮窗 | 第 3 回合 重放；结论 03 打得起 |
| 6 | 55–70 attack | tutorial-intruder | 第 4 回合 攻击；§ 标记 + 四模式 + 载荷流水线；结论 04 试得全 |
| 7 | 70–82.5 authz | **无现成截图：示意板**（角标「界面示意」） | 第 5 回合 权限测试；三层判决 + 四态色标；结论 05 权可判 |
| 8 | 82.5–95 hammer | hammer.png | 第 6 回合 并发测试；VU 仪表 + 实时结果；结论 06 压得住 |
| 9 | 95–102.5 phone | **Canvas 复刻手机** + 桌面扫码弹窗 | 第 7 回合 手机入场：扫码 → CA 指纹 → VPN 连接；结论 07 连得上 |
| 10 | 102.5–112.5 link | 手机 + 桌面历史卡 | 联动实验：手机请求实时进桌面；拦截/重放/攻击；「联动通过」 |
| 11 | 112.5–120 endcard | logo-ink | 叮咚 · HTTP(S) 安全测试工作台 · 开源 · 本地 · 跨平台 · v1.39.0；「实验结束，轮到你」 |

- 计分牌「实验进度 N / 7」右上常驻；每回合结论落「叮—咚」铃音并逐层升调。
- 落版：112.5 白场呼吸 + 金环扩散；95.0 手机入场前同样留呼吸。

## 旁白（voice）

- 引擎：edge-tts（`promo/.venv`，需代理 `http://127.0.0.1:7890`）。
- 音色 A/B：A = `zh-CN-YunxiNeural`（阳光快语速）；B = `zh-CN-YunjianNeural`（低沉死板反差）。语速定为 **+30%**（实测 ≈4.7–5.2 字/秒），先 A/B 盲听定稿再生成全片。
- 脚本 20 句见 `copy.js` 的 `VO[]`（at = 起始秒、max = 槽位上限）。全片同一音色逐句合成、按排槽拼接为 120.000s；超槽位先提语速重合成，仍超则删字（只删不加）。
- 流水线：`vo-plan.mjs` → `vo_gen.py`（缓存 + 测量）→ `vo-assemble.mjs`（拼 120s + segments.json）→ `narration.mjs import` → `make-audio.sh`（music + sfx + mix + check）。

## 声音设计（sound）

- 音乐层 `score.mjs`：C 大调俏皮实验室气质；拨弦/marimba 8 分律动随回合加层；95–102.5s 剥离为心跳 sub；102.5s tutti 回归；落版 Cmaj9。
- 音效层 `score-sfx.mjs`：切点 whoosh、砸章（impact+click）、打字、扫码 swipe、飞线 blip、glitch、riser、shimmer。
- 「叮—咚」动机逐回合升调：C5-A4 → D5-B4 → E5-C5 → F5-D5 → G5-E5 → A5-F5 → 终局 C6-A5；落版 C6-G5。
- 混音：`narration.mjs mix --bgm-gain 0.40 --sfx-gain 0.62 --duck-db -12`，旁白区间自动 duck；母带 −14 LUFS / TP ≤ −1 dBTP。

## 手机复刻规格（phone-kit.js）

- 手机框 330×716 逻辑单位（≈1080×2340），`#1A2029` 框 + 金边；屏 `#0A0C10`、卡 `#12161D`、线 `#28303B`、金 `#C9A45C`、亮金 `#E8C97A`、主文 `#F2EFE8`、次文 `#9AA3AF`、成功绿 `#3FBF8F`（仅屏内，审计遮罩）。
- 三屏：扫码（金取景框 + 扫描光束 + 最近扫码空态）、安装根 CA（指纹两行 + SHA-256 一致 + root 双写徽章 + 四步时间线）、连接（已连接脉冲 + 昵称/代理地址/CA 状态 + 时长/上下行 + VPN 主按钮）。
- 桌面「移动端扫码配置」弹窗 Canvas 复刻：QR 白卡（示意模块，不伪造可扫数据）+ 昵称身份条 + 局域网地址/连接串/CA 指纹 + 导出按钮。

## 构建与验收（build）

```bash
# 依赖（一次性）
sh ~/.qoder/skills/motion-showreel/scripts/setup.sh
uv venv promo/.venv && https_proxy=http://127.0.0.1:7890 uv pip install --python promo/.venv/bin/python edge-tts

# 素材/字体（copy.js 改字后必须重跑）
sh promo/scripts/sync-shared.sh promo/v02-lab
http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890 sh promo/scripts/make-cjk-subset.sh promo/v02-lab
node promo/scripts/check-fonts.mjs promo/v02-lab

# 旁白（先 A/B 定音色再全片）
sh promo/scripts/make-vo.sh promo/v02-lab zh-CN-YunxiNeural +30% yunxi
node promo/scripts/vo-ab.mjs promo/v02-lab ab-yunxi      # A/B 试听样音

# 音乐 + 音效 + 混音
sh promo/scripts/make-audio.sh promo/v02-lab

# 正式构建（AUDIO=file 已在 build.sh 内定）
cd promo/v02-lab && sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4

# 封面 / poster
sh promo/scripts/cover.sh promo/v02-lab
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v02-lab --poster 119.0

# 审计
sh promo/scripts/audit.sh promo/v02-lab
```

- 技术验收：1920×1080 / 30fps / **120.000s** / 音轨存在 / 无黑帧 / −14±1.5 LUFS / TP ≤ −1 dBTP / 确定性通过 / narration check 全 PASS。
- `check-motion`：10 切点带速、入镜 ≥250px/s、出场 ≥300px/s、有效放大 ≤1.30、末镜持续运动。
- `check-palette`：源码 token + `?audit=1` 设计层 + 成片抽查三档；金带豁免见 `shared/brand.md`。

## 约定与风险（gotchas）

- 文案只在 `copy.js`；改字后必须重跑中文字体子集，否则豆腐块（`check-fonts` 兜底）。
- AUDIO=file：`audio/final.wav` 必须精确 120.000s（build 前 ffprobe 校验 ±0.05s）；旁白不得自动裁剪。
- edge-tts 依赖网络：代理 + 逐句缓存（text/voice/rate 哈希）；缓存不入库。
- 渲染量大（3600 帧）：先 960×540 粗剪，正式片约 20–35 分钟。
- 花字密度：每镜 ≤1 贴纸 + 1 章节/结论章 + 1 三字内小标；text-check 材料必看。
- 金色只进实验记录层；新增色值先过 `check-palette --source`。
- authz 无真实截图：示意板 + 「界面示意」角标，不冒充实拍。

## 素材与授权（credits）

- 产品截图：本仓库帮助中心与文档素材（项目自有）。
- App 图标：`design/app-icon/setD/final/master-ink.png`（项目自有）。
- 字体：Inter（OFL 1.1）、Noto Sans SC（OFL 1.1）、JetBrains Mono（OFL 1.1）。
- 动效编排借鉴 [video-shotcraft](https://github.com/GitHubNull/video-shotcraft)（Apache-2.0）手法并 Canvas 重写，未复制其代码与素材；研读副本仅 `tmp/reference/`（不入库）。
- 未使用任何第三方视频/音乐素材；配乐由 motion-showreel 内置合成器生成。
