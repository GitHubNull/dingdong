# promo — 叮咚推广片工程

纯代码生成的「叮咚」产品推广视频。每支片子一个**自包含**版本目录（motion-showreel 管线：确定性 `render(t)` 页面 → 无头 Chromium 逐帧 → ffmpeg）。

## 版本表

| 版本 | 规格 | 结构 | 状态 | 成片 |
|---|---|---|---|---|
| v06-flow | 目标：横竖各 90s · 1920×1080 / 1080×1920 · 30fps | 《看清请求》：全代码绘制的桌面 + Android App 请求旅程（五幕：连接/会话/越权/并发/收尾） | **已完成并发布**（2026-12-09）：台词 13 句 + 配音（E 加停顿 86.254s）+ 声音设计定稿；五幕 v1 打磨完成并经\u201c初稿完成\u201d确认；双版 MP4 已导出（2700 帧 / 90.000s / 30fps，AAC −15.45 LUFS / TP −2.39，无黑帧）并以两条独立稿件投稿 B 站：横版 BV16dChz7EAG / 竖版 BV1qFCazyE3J（审核中；科技数码分区；保留\u201c含AI生成内容\u201d声明；简介不含开源地址） | MP4：`out/dingdong-qingqing-90s-landscape.mp4`、`out/dingdong-qingqing-90s-portrait.mp4`；预览 `film.html`（横）/`film.html?portrait=1`（竖）；混音由 `score.mjs` 重建；记录见 `production.json` |
| v01-keynote | 45s · 1920×1080 · 30fps · −14.1 LUFS · 无旁白 | 10 镜 / 96 BPM × 18 小节 / 白色玻璃舞台 + 交互演示（光标点击 / 点击局部放大 / 报文编辑打字 / § 标记） | **已交付（2026-12-06，含交互动效；技术验收全 PASS，禁色审计通过）** | `v01-keynote/out/final.mp4`（约 29.8MB，gitignore） |
| v02-lab | 120s · 1920×1080 · 30fps · 中文 TTS 旁白（edge-tts 云希 +30%）+ 合成配乐 + 音效 | 11 镜 / 96 BPM × 48 小节 / 实验记录层：**对标 Burp 的「第 N 忍 → 自己做一个」七忍**（历史/拦截/重放/攻击/越权/并发/手机联动） | **已交付（2026-12-07，Burp 对照版；确定性/禁色/运动/成片抽查全 PASS）** | `v02-lab/out/final.mp4`（约 63.3MB，gitignore） |
| v05-forward | 未实现（仅剧本） | 一屏十二小时《放行》：纯桌面录屏、无旁白、全屏幕文字；社区版 → 专业版 → 手机联动 | 尝试版（剧本存档，2026-12-07） | — |
| v04-trace | 570s · 1920×1080 · 30fps · 中文 TTS 旁白（云希 +30%，10 句）+ 合成配乐 + 音效 | 11 幕 / 96 BPM × 228 小节 / **《网络谜踪》式一案到底软广**：领券并发复用 → 预热页源码反转 → 手机复现 → 修复验证；视频通话小窗 | **已交付（2026-12-07；inspect 九项技术检查全 PASS、audit 五段全 PASS；单章重渲拼接 + 384k 换轨）** | `v04-trace/out/final.mp4`（约 164.7MB，gitignore） |
| v03-days | 480s · 1920×1080 · 30fps · 中文 TTS 旁白（云希 +30%）+ 合成配乐 + 音效 | 10 幕 / 96 BPM × 192 小节 / **纯屏幕叙事软广**（聊天/桌面便签/Burp 抽象灰窗）：「交付倒计时 24 小时」痛点驱动 + 便签/页签生长 + 中段「自己攒的」揭示 + 手机联动 | **已交付（2026-12-07；inspect 九项技术检查全 PASS、audit 五段全 PASS；分章构建 + 384k 换轨）** | `v03-days/out/final.mp4`（约 136.8MB，gitignore） |

状态取值：草稿 → 风格帧确认 → 预览确认 → 已交付。

## 目录

```
promo/
├── README.md            # 本文件：版本表、流程、素材授权
├── shared/              # 跨版本母版（渲染时复制进版本目录，不直接引用）
│   ├── brand.md         # 色板/禁色/字体/镜头语法/玻璃参数
│   ├── copy.zh.md       # 全片文案（人读；机器源为版本内 copy.js）
│   ├── fonts/           # InterVariable.woff2 + NOTICE.md（中文字集按版本文案生成，不入 shared）
│   └── ui-shots/        # 帮助中心截图 + logo-ink.png
├── scripts/
│   ├── new-version.sh   # 新版本 = scaffold + sync-shared +（可选 --from 复制源码）+ 字体子集
│   ├── sync-shared.sh   # 复制 shared 字体/截图进版本目录（渲染器禁止跨目录引用）
│   ├── make-cjk-subset.sh  # 按 copy.js 用字生成 Noto SC 子集（Google Fonts text=）
│   ├── cover.sh         # 渲染视频封面（1920×1080 / 1280×720 / 1200×750）
│   ├── check-fonts.mjs  # 文案字符 ⊆ 子集清单
│   ├── check-motion.mjs # 无静止切（切点 ≥3px/帧）、入/出场速度、有效放大 ≤1.30、落版持续运动
│   ├── check-palette.mjs# 禁色审计：源码色值 / ?audit=1 遮罩静帧 / 成片抽查
│   └── audit.sh         # 串起上述审计
├── v01-keynote/         # 第一版（motion-showreel 项目，自包含）
    ├── index.html  scene.js  scene-motion.js  motion.js  timeline.js  copy.js  score.mjs  build.sh
    ├── brief.md         # 需求/对标/分镜/声音/构建/风险
    ├── fonts/ assets/   # shared 同步副本（git 跟踪 woff2 与 png）
    └── out/ qa/ audio/ .showreel-editor/   # 生成物（gitignore）
├── v02-lab/             # 第二版《叮咚实验室》：Burp 对照七忍 + 中文 TTS 旁白
│   ├── index.html  scene.js  shots-a.js  shots-b.js  fx-lab.js  phone-kit.js  authz-kit.js
│   ├── timeline.js  copy.js  score.mjs  score-sfx.mjs  build.sh  brief.md  review_log.md
│   └── fonts/ assets/ out/ qa/ audio/     # 同上（生成物 gitignore）
└── v03-days/            # 第三版《交付倒计时》：8 分钟纯屏幕叙事软广（聊天/桌面/便签/Burp 灰窗）
    ├── index.html  scene.js  screenworld.js  chat-kit.js  module-card.js  cursor.js  product-kit.js
    ├── acts/  timeline.js  copy.js  score.mjs  score-sfx.mjs  chapters.json  build.sh  brief.md  review_log.md
    └── fonts/ assets/ out/ qa/ audio/     # 同上（生成物 gitignore）
```

旁白流水线脚本：`promo/scripts/{vo-plan.mjs, vo_gen.py, vo-assemble.mjs, vo-ab.mjs, make-vo.sh, make-audio.sh}`
（依赖仓库内 `promo/.venv` + edge-tts；`audio/` 全部为生成物，不入库）。

## 常用命令

```bash
# 新建一个版本（可复制 v01 源码做变体）
sh promo/scripts/new-version.sh v02-xxx --from v01-keynote

# 素材/字体同步与校验
sh promo/scripts/sync-shared.sh promo/v01-keynote
http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890 \
  sh promo/scripts/make-cjk-subset.sh promo/v01-keynote
node promo/scripts/check-fonts.mjs promo/v01-keynote

# 静帧 / 联系单 / 封面
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v01-keynote --still 1.4,8.6,41.8 --sheet
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v01-keynote --poster 44.5

# 工作区预览（用户确认后再导出）
node ~/.qoder/skills/motion-showreel/scripts/editor.mjs promo/v01-keynote --size 1920x1080 --fps 30

# 视频封面（?cover=1；品牌字标 + 真实截图或卡 + 取景括号/扫描带）
sh promo/scripts/cover.sh promo/v01-keynote
#   → out/cover-1920x1080.png · out/cover-1280x720.png · out/cover-bilibili-1200x750.png

# 正式构建（确定性 → 渲染 → 文字检查 → 技术验收）
cd promo/v01-keynote && sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4

# 契约与禁色审计
sh promo/scripts/audit.sh promo/v01-keynote
```

### v02-lab（中文旁白版）

```bash
# 一次性：仓库内 TTS 环境
uv venv promo/.venv && https_proxy=http://127.0.0.1:7890 uv pip install --python promo/.venv/bin/python edge-tts

# 旁白：A/B 样音 → 定稿全片（缓存按 text/voice/rate 分键）
sh promo/scripts/make-vo.sh promo/v02-lab zh-CN-YunxiNeural +30% yunxi
node promo/scripts/vo-ab.mjs promo/v02-lab ab-yunxi     # audio/ab-ab-yunxi.mp3

# 音乐 + 音效 + 混音（ducking、−14 LUFS；输出 audio/final.wav 精确 120s）
sh promo/scripts/make-audio.sh promo/v02-lab

# 正式构建（build.sh 已固定 AUDIO=file）
cd promo/v02-lab && sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4
```

## 素材与授权

- 产品截图：`src/frontend/src/assets/help/tutorial-*.png`（本仓库帮助中心素材，项目自有）。
- App 图标：`design/app-icon/setD/final/master-ink.png`（与生产图标同源，项目自有）。
- 字体：Inter（OFL 1.1）、Noto Sans SC（OFL 1.1）、JetBrains Mono（OFL 1.1），见 `shared/fonts/NOTICE.md`。
- 未使用任何第三方视频/音乐素材；配乐由 motion-showreel 内置合成器生成。

## 动效配方来源

部分动效编排借鉴 [video-shotcraft](https://github.com/GitHubNull/video-shotcraft)（上游 [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)，Apache-2.0）的镜头配方库：crash-zoom-punch（切点急推 + 轻曝光）、逐字标题与字距收敛眉标、scan-bracket-sweep（取景括号 + 扫描带）、SpeedBlur 思路（玻璃残影与速度线）、marker-underline 落版字标、节拍脉冲。代码均为 Canvas 白场化重实现，未复制原仓库代码与素材；研读副本仅在 `tmp/reference/`（不入库）。
