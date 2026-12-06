# promo — 叮咚推广片工程

纯代码生成的「叮咚」产品推广视频。每支片子一个**自包含**版本目录（motion-showreel 管线：确定性 `render(t)` 页面 → 无头 Chromium 逐帧 → ffmpeg）。

## 版本表

| 版本 | 规格 | 结构 | 状态 | 成片 |
|---|---|---|---|---|
| v01-keynote | 45s · 1920×1080 · 30fps · −14.1 LUFS · 无旁白 | 10 镜 / 96 BPM × 18 小节 / 白色玻璃舞台 + 交互演示（光标点击 / 点击局部放大 / 报文编辑打字 / § 标记） | **已交付（2026-12-06，含交互动效；技术验收全 PASS，禁色审计通过）** | `v01-keynote/out/final.mp4`（约 29.8MB，gitignore） |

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
└── v01-keynote/         # 第一版（motion-showreel 项目，自包含）
    ├── index.html  scene.js  scene-motion.js  motion.js  timeline.js  copy.js  score.mjs  build.sh
    ├── brief.md         # 需求/对标/分镜/声音/构建/风险
    ├── fonts/ assets/   # shared 同步副本（git 跟踪 woff2 与 png）
    └── out/ qa/ audio/ .showreel-editor/   # 生成物（gitignore）
```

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

## 素材与授权

- 产品截图：`src/frontend/src/assets/help/tutorial-*.png`（本仓库帮助中心素材，项目自有）。
- App 图标：`design/app-icon/setD/final/master-ink.png`（与生产图标同源，项目自有）。
- 字体：Inter（OFL 1.1）、Noto Sans SC（OFL 1.1）、JetBrains Mono（OFL 1.1），见 `shared/fonts/NOTICE.md`。
- 未使用任何第三方视频/音乐素材；配乐由 motion-showreel 内置合成器生成。

## 动效配方来源

部分动效编排借鉴 [video-shotcraft](https://github.com/GitHubNull/video-shotcraft)（上游 [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft)，Apache-2.0）的镜头配方库：crash-zoom-punch（切点急推 + 轻曝光）、逐字标题与字距收敛眉标、scan-bracket-sweep（取景括号 + 扫描带）、SpeedBlur 思路（玻璃残影与速度线）、marker-underline 落版字标、节拍脉冲。代码均为 Canvas 白场化重实现，未复制原仓库代码与素材；研读副本仅在 `tmp/reference/`（不入库）。
