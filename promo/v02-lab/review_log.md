# Review Log — v02-lab《叮咚实验室》

## 2026-12-07 · 初版落地（风格帧 round 1）

- 起骨架：`new-version.sh v02-lab --from v01-keynote`；扩展 `new-version.sh` FROM 列表（scene-kit / fx / interactions / motion / cover）。
- 素材：`traffic.png` / `websocket.png` / `hammer.png` 进入 `shared/ui-shots`；index.html 资产表更新。
- 新增：`fx-lab.js`（网格纸 / 贴纸 / 金色手绘标记 / 砸章 / 结论卡 / 计分牌 / 铃波 / 扫码光束 / 飞线 / 故障条）、`phone-kit.js`（手机三屏 + 桌面扫码弹窗）、`authz-kit.js`（权限示意板）。
- 色板契约升级：`shared/brand.md` 实验记录层 + `check-palette.mjs` 金带豁免（H 32–46°、S 0.24–0.68、V 0.55–0.98）；`audit.sh` 范围 0:120；`check-motion.mjs` 末镜段参数化。
- 首轮静帧（`qa/stills1`）发现并修复：
  - 痛点工具卡出场时间笔误（14.9s → 0.85s，此前卡片一直不可见）；
  - 标题镜设备剪影过重，移除（落版同步移除）；
  - 权限板三层判决卡整体随勾选透明（改为卡片常显、仅勾选与徽章动画）；
  - 手机底栏文字被屏裁（上移 8 单位）；指纹按冒号边界断行；
  - 联动列表新行与页眉重叠（重排为「页眉 / 三槽位实时行 / 分隔线 / 五行历史」）；
  - 302 状态文案琥珀色触禁（改 slate `#475569`）。
- 二轮静帧（`qa/stills2`）复查通过；`check-motion` PASS（10 切点带速、入离场速度、放大 ≤1.30、末镜持续运动）；`check-palette --source` PASS。

## 2026-12-07 · 配音与混音

- edge-tts 语速标定：+10% ≈4.1 字/秒，+30% ≈4.7–5.2 字/秒；按实测重排 20 句槽位（`copy.js VO[]`），收尾句精简为「轮到你了。」（只删不加）。
- 云希 +30% 全量 20 句全部落槽；`audio/narration.wav` 120.000s；`narration check` 10 项全 PASS。
- 音乐 `score.mjs`（C 大调、逐回合加层、95s 心跳剥离；修正 `min7` 和弦名）/ 音效 `score-sfx.mjs`；`mix --duck-db -12` → `audio/final.wav` 120.000s。
- A/B 试听样音：`audio/ab-ab-yunxi.mp3`（云希 +30%）与 `audio/ab-ab-yunjian.mp3`（云健 +30%），同稿三句（n01 / n10 / n19）。

## 用户确认（2026-12-07）

- [x] 音色：**A 云希 `zh-CN-YunxiNeural` +30%**（粗剪默认即此音色，无需重合成）。
- [x] 花字/实验层密度：**当前密度合适**（不再收紧/夸张）。
- [x] 构图修复复核：540p 粗剪 `out/draft.mp4` 120.000s、音轨齐、成片禁色抽查 PASS。

## 2026-12-07 · 正式成片

- 1080p 构建 `BUILD_EXIT=0`：`out/final.mp4` 1920×1080 / 30fps / **120.000s** / −14.9 LUFS / TP −1.2 dBTP；inspect 技术验收全 PASS。
- 音频精修一轮：低端增强（63Hz +3.1dB，消除 thin 警告）、95.0/112.5s「呼吸」加长、95s 落点 crash+impact+sub 增重；`final.wav` 重混后**无损换轨**（-c:v copy）并复验。
- `audit.sh` 五段全 PASS：源码色值、241 帧设计层禁色（最差 0.008%）、check-motion（10 切点带速/放大 ≤1.30）、成片禁色抽查。
- 文字检查（`qa/text.json`）：仅记录「盖章刻意压在工具卡上」与示意卡内 13–17px 微标注（等同真实截图内 UI 字号），人工确认保留。
- 交付物：`out/final.mp4`（约 62.8MB）、`out/poster.png`、三尺寸封面（1920×1080 / 1280×720 / B 站 1200×750）；源码文件全部 ≤500 行。

## 状态：已交付（2026-12-07）· 未打 tag / 未推送
