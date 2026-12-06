# Review Log — v03-days《交付倒计时》

## 2026-12-07 · 六分钟纯屏幕剧落地

- 起骨架：`new-version.sh v03-days --from v02-lab`；手动拷入 `burp-kit / phone-kit / authz-kit / fx-lab`；
  补 `mock.png / session.png` 截图素材进 `shared/ui-shots` 与版本 assets。
- 新组件：`screenworld.js`（深色桌面/任务栏倒计时/窗口 chrome/toast/时间章）、`chat-kit.js`（虚构项目群、
  气泡/文件卡/正在输入/输入逐字/滚动跟随/宽度重排推近）、`module-card.js`（模块诞生金卡 + 八图标 + Finale 3×3 工作台）、
  `cursor.js`、`product-kit.js`（截图窗眉/终端/历史列表/Hammer 面板/Burp 三道具）；`acts/` 四组十幕。
- 通用化：`vo-assemble.mjs` 缺省从版本 `timeline.js` 读 DUR；`make-audio.sh` / `audit.sh` 时长自适应（360s）；
  `make-cjk-subset.sh` 增加 URL 长度护栏（v03 为 411 字 / 3.7KB，单请求安全）。
- 素材与文案：`copy.js` 全量重写（`CHAT` 19 气泡 + 3 toast + 十幕 UI + 37 句 VO）；字体子集 411 字重建通过。
- 旁白：云希 +30%，37 句一次全部落槽；`narration.wav` 360.000s，`narration check` 全 PASS。
- 音频：`score.mjs` 144 小节（随幕加层、深夜心跳、八连升模块铃）单遍合成成功（music 21.4s / sfx 7.2s）；
  `final.wav` 360.000s、混音与 ducking PASS。
- 画面调试与修复：
  - `scene.js` 漏传 `frostTexture` → 截图卡 drawImage 报错（已修）；
  - 模块卡按幕取模块：`capture → history` 映射缺失导致首张模块卡不显示（已修）；
  - 抓包幕「本地工程 · 已保存」+ 三枚能力 chips 压到窗眉（移至同一行、chips 右排）；
  - 扫码弹窗左缘压聊天（弹窗右移至 cx 980 / w 600）；
  - 落版八图标标签重叠（插件模块缩写为「WS / Mock / 会话」、行距 158）；
  - **聊天淡出失效根因：`seg(336.2, 337.2)` 漏传 `t`** → 恒 0；同时聊天/右舞台需要整体 alpha，
    而子组件内部会改写 `globalAlpha` → 聊天改为离屏画布合成，右舞台只做位移；
  - 组件长模块名自适应降字号（「WebSocket / Mock / 会话」）。
- 单帧复核：A0 群聊派单、A1 灰弹窗替换、A2 推近+挂起、A3 标签地狱、A4 限速、A5 矩阵/判决、
  A6 终端/Hammer、A7 三连快剪、A8 扫码/联动、A9 工作台/落版均成立。

## 2026-12-07 · 正式成片（交付）

- 540p 粗剪用户确认「直接出正式片」。
- 1080p 分章构建（10 章、可断点续渲）；`--out` 相对路径会按 manifest 根二次拼接，交付改用绝对路径。
- 音频：`make-audio.sh` 增加 TP −4.5 母带（实测 −15.0 LUFS）；ffmpeg 原生 AAC 256k 对 bass 重母带真峰值过冲至 +1.8 dBTP，
  交付改为**视频流直拷 + 384k AAC 换轨**（实测 −3.4 dBTP / −15.0 LUFS）。
- 技术验收（inspect）：10800 帧 / 1920×1080 / 360.000s / 音轨在 / 无黑帧 / −15.0 LUFS / TP −3.4 dBTP 全 PASS。
- `audit.sh` 五段全 PASS：源码色值、361 帧设计层禁色（最差 0.013%）、check-motion（9 切点带速/放大 ≤1.30/落版持续推近）、
  成片禁色抽查（1080 帧）。`check-palette --mp4` 缓冲上调至 800MB（6 分钟片超 400MB）。
- 文字检查（540p 尺度材料）：358 条 tiny 为任务栏/聊天 meta 等 chrome 微标注在 540p 的尺度假象（1080p 下气泡 27px、模块卡 ≥25px）；
  落版行与图标标签目检无重叠。人工判定放行。
- 交付物：`out/final.mp4`（360.000s，约 103.4MB）、`out/poster.png`、三尺寸封面；源码文件全部 ≤500 行。

## 状态：已交付（2026-12-07）· 未打 tag / 未推送
