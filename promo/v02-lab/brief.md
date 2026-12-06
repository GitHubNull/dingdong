# Brief — v02-lab《叮咚实验室》（Burp 对照版）

## 需求（inputs）

- 产品：叮咚（Dingdong）— Tauri v2 + Vue 3 的 HTTP(S) 抓包 / 拦截 / 重放安全测试工作台；移动端 Flutter App（墨夜金钟）与桌面联动。
- 目标：120 秒产品推广片，16:9 · 1920×1080 · 30fps；交付 MP4 + 可编辑源码 + poster + 三尺寸封面。
- 受众与渠道：开发者 / 安全测试工程师；B 站、官网、GitHub Release。
- 声音：**中文 TTS 人声旁白（edge-tts 云希 +30%）+ 合成器配乐 + 音效**；无外部音频素材。
- 叙事：**对标业内最有名的 Burp Suite**——每个卖点都从「用 Burp 时忍了很久的痛点」推出来：
  **第 N 忍（痛点）→ 忍无可忍 → 自己做一个 → 功能演示 → 通了**。七忍覆盖：抓包与历史、拦截、重放、攻击、权限测试、并发测试、手机联动。
- 剧本编排：模仿 B 站科普整活（「立项做实验 → 分回合计分 → 结论盖章 → 升华」）的**结构语法**。

## 合规红线（comparative claims）

- 只做**事实性对照**：Burp Community 版不保存工程、Intruder 限速；无内置越权判决（依赖插件、肉眼比对）；
  手机测试需手动配代理并安装证书、Android 7+ 默认不信任用户证书——均为公开事实。
- **不复制 Burp 的界面与商标视觉**：片中的「Burp Suite」为原创绘制的抽象灰窗（标题文字 + 三分区线框），不含其 Logo/图标/真实截图。
- 不出现任何真实 UP 主姓名 / 肖像 / 标志性原句；不虚构数据指标（无百分比、无「效率提升 N 倍」）。
- 结尾明确「Burp 依然是标杆，值得尊敬」，只主张日常小别扭的改善，不做替代性宣称。

## 结构（96 BPM × 48 小节 = 120.000s，切点 12.5/17.5/30/42.5/55/70/82.5/95/102.5/112.5）

| # | 镜头 | 素材 | 忍点 → 我们的做法 |
|---|---|---|---|
| 1 | 0–12.5 pain | 抽象 Burp 灰窗 + 忍点标签 | 四连忍：忘了点 Forward / Community 限速 / 越权靠肉眼 / 手动装证书 → 盖章「忍无可忍」 |
| 2 | 12.5–17.5 title | 网格实验纸 | 「关于我决定不再忍这件事」+「立项批准」+「实验对象：一个用了很多年 Burp 的你」 |
| 3 | 17.5–30 capture | tutorial-capture + traffic + WebSocket 芯片 | 第 1 忍 历史不丢：社区版一关全清零 → 历史存本地工程；HTTP/WS/多监听；结论 01 本金都在 |
| 4 | 30–42.5 intercept | tutorial-intercept | 第 2 忍 拦截不挂：忘点 Forward 挂一晚上 → 30 秒自动放行、三视图改包、响应/WS 同队列；结论 02 不卡死 |
| 5 | 42.5–55 repeater | tutorial-repeater + 历史浮窗 | 第 3 忍 标签自由：Repeater 标签开到手软 → 每发一条记录、响应对比在旁边；结论 03 留痕 |
| 6 | 55–70 attack | tutorial-intruder | 第 4 忍 免费满速：社区限速/专业版续费 → 免费满速、4 种打法、载荷链、资源池；结论 04 随便打 |
| 7 | 70–82.5 authz | **示意板**（角标「界面示意」） | 第 5 忍 判决自动：插件勾矩阵/肉眼找差 → 三种模式 + 三层自动判决 + 四态色标；结论 05 一眼定案 |
| 8 | 82.5–95 hammer | hammer.png | 第 6 忍 压得住：Intruder 一格一格等 → Hammer VU/管道/Go 脚本/11 模板/实时表；结论 06 压得住 |
| 9 | 95–102.5 phone | **Canvas 复刻手机** + 桌面扫码弹窗 | 第 7 忍 扫码即连：手动代理+证书+系统不信任 → 扫码/CA 指纹/VPN；结论 07 一扫就好 |
| 10 | 102.5–112.5 link | 手机 + 桌面历史卡 | 联动现场：手机请求实时进桌面，拦截/重放/攻击；「联动通过」 |
| 11 | 112.5–120 endcard | logo-ink | 叮咚 · HTTP(S) 安全测试工作台 · 开源·免费·本地·中文；chips 会话/Mock/WebSocket/编解码/比较/插件；「忍无可忍？别忍了」 |

- 每回合开场有「Burp：…」忍点标签，2.1s 后被金笔划掉、4s 前淡出；章节章为「第 N 忍」；
  右上计分牌「痛点清除 N / 7」；每回合结论落「叮—咚」铃音并逐层升调；「通过」章改为「通了」。
- 落版：112.5 白场呼吸 + 金环扩散；95.0 手机入场前同样留呼吸。

## 旁白（voice）

- 引擎：edge-tts（`promo/.venv`，代理 `http://127.0.0.1:7890`）；音色 **`zh-CN-YunxiNeural`（云希）+30%**（A/B 后用户定稿）。
- 20 句见 `copy.js` 的 `VO[]`（at = 起始秒、max = 槽位上限）。全片同音色逐句合成、按排槽拼接为 120.000s；超槽位先提语速重合成，仍超则删字（只删不加）。
- 流水线：`vo-plan.mjs` → `vo_gen.py`（缓存 + 测量）→ `vo-assemble.mjs` → `narration.mjs import` → `make-audio.sh`（music + sfx + mix + check）。

## 声音设计（sound）

- 音乐层 `score.mjs`：C 大调俏皮实验室气质；拨弦/marimba 8 分律动随回合加层；95–102.5s 剥离为心跳 sub；
  102.5s tutti 回归；落版 Cmaj9；95.0/112.5 前各留 0.5s「呼吸」并由 crash + sub 落点接住。
- 音效层 `score-sfx.mjs`：切点 whoosh、砸章、打字、扫码 swipe、飞线 blip、glitch、riser、shimmer。
- 「叮—咚」动机逐回合升调：C5-A4 → D5-B4 → E5-C5 → F5-D5 → G5-E5 → A5-F5 → 终局 C6-A5；落版 C6-G5。
- 混音：`narration.mjs mix --bgm-gain 0.46 --sfx-gain 0.62 --duck-db -12`；母带 −14 LUFS / TP ≤ −1 dBTP。

## 手机复刻规格（phone-kit.js）

- 手机框 330×716 逻辑单位，`#1A2029` 框 + 金边；屏 `#0A0C10`、卡 `#12161D`、线 `#28303B`、金 `#C9A45C`、亮金 `#E8C97A`、主文 `#F2EFE8`、次文 `#9AA3AF`、成功绿 `#3FBF8F`（仅屏内，审计遮罩）。
- 三屏：扫码（金取景框 + 扫描光束 + 最近扫码空态）、安装根 CA（指纹两行 + SHA-256 一致 + root 双写徽章 + 四步时间线）、连接（已连接脉冲 + 昵称/代理地址/CA 状态 + 时长/上下行 + VPN 主按钮）。
- 桌面「移动端扫码配置」弹窗 Canvas 复刻：QR 白卡（示意模块）+ 昵称身份条 + 局域网地址/连接串/CA 指纹 + 导出按钮。

## 视觉系统

- 白场玻璃舞台（产品层）+ 实验记录层（网格纸/金标记/贴纸/砸章/计分牌/铃波）。
- 品牌金 `#C9A45C`/`#E8C97A` 仅限实验记录层（贴纸描边、手绘标记、章、手机框、飞线），金面积 ≤2%/帧；
  `check-palette.mjs` 金带豁免：H 33–46° 且（V<0.30 或 S 0.18–0.72）；橙/紫/品红仍禁。
- 新增 `burp-kit.js`：抽象 Burp 灰窗（原创线框）+ 忍点标签（金笔划掉）。
- 相机：Catmull-Rom + 切点 whip + 入场已在动 + ease-in 出场；无静止切；世界层统一 1920 设计空间绘制后整体缩放（540p 粗剪/审计与 1080p 构图一致）。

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
sh promo/scripts/make-vo.sh promo/v02-lab zh-CN-YunxiNeural +30% main

# 音乐 + 音效 + 混音
sh promo/scripts/make-audio.sh promo/v02-lab

# 正式构建（AUDIO=file 已在 build.sh 内定）
cd promo/v02-lab && sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4

# 封面 / poster / 审计
sh promo/scripts/cover.sh promo/v02-lab
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v02-lab --poster 119.0
sh promo/scripts/audit.sh promo/v02-lab
```

- 技术验收：1920×1080 / 30fps / **120.000s** / 音轨存在 / 无黑帧 / −14±1.5 LUFS / TP ≤ −1 dBTP / 确定性通过 / narration check 全 PASS。
- `check-motion`：10 切点带速、入镜 ≥250px/s、出场 ≥300px/s、有效放大 ≤1.30、末镜持续运动。
- `check-palette`：源码 token + `?audit=1` 设计层 + 成片抽查三档。

## 约定与风险（gotchas）

- 文案只在 `copy.js`；改字后必须重跑中文字体子集，否则豆腐块（`check-fonts` 兜底）。
- AUDIO=file：`audio/final.wav` 必须精确 120.000s（build 前 ffprobe 校验 ±0.05s）；旁白不得自动裁剪。
- edge-tts 依赖网络：代理 + 逐句缓存（text/voice/rate 哈希）；缓存不入库。
- 渲染量大（3600 帧）：先 960×540 粗剪，正式片约 20–35 分钟。
- 忍点标签节奏：出现 4s 内必须被划掉淡出，避免与结论卡/计分牌抢注意力；text-check 材料必看。
- 金色只进实验记录层；新增色值先过 `check-palette --source`。
- authz 无真实截图：示意板 + 「界面示意」角标，不冒充实拍。
- Burp 对照只讲公开事实，不涉商标视觉；新增强对照文案需按 §合规红线 复核。

## 素材与授权（credits）

- 产品截图：本仓库帮助中心与文档素材（项目自有）。
- App 图标：`design/app-icon/setD/final/master-ink.png`（项目自有）。
- 字体：Inter（OFL 1.1）、Noto Sans SC（OFL 1.1）、JetBrains Mono（OFL 1.1）。
- 动效编排借鉴 [video-shotcraft](https://github.com/GitHubNull/video-shotcraft)（Apache-2.0）手法并 Canvas 重写，未复制其代码与素材；研读副本仅 `tmp/reference/`（不入库）。
- 未使用任何第三方视频/音乐素材；配乐由 motion-showreel 内置合成器生成；片中的「Burp Suite」窗为原创抽象绘制，非其界面素材。
