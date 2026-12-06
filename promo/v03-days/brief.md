# Brief — v03-days《交付倒计时》

## 需求（inputs）

- 产品：叮咚（Dingdong）— HTTP(S) 抓包 / 拦截 / 重放安全测试工作台；移动端 Flutter App（墨夜金钟）与桌面联动。
- 目标：**6:00.0**（96 BPM × 144 小节）超长推广片，16:9 · 1920×1080 · 30fps；交付 MP4 + 可编辑源码 + poster + 三尺寸封面。
- 形式：**纯屏幕叙事短剧**（类似《网络谜踪》）：全片只有深色桌面、群聊、浏览器、终端、Burp 抽象灰窗与叮咚界面；无生活场景、无人物出镜。
- 故事线：**交付倒计时 24 小时**——上午接单、通宵、次日 09:30 交付（虚构电商客户「启源电商」）。
  每幕固定节奏：群聊/桌面事件发现痛点 → 用 Burp 的狼狈尝试 → 忍无可忍 → 叮咚模块演示 → 「于是它成了叮咚的模块：XXX」金卡 + 升调铃 + 任务栏金点。
- 声音：单人旁白（edge-tts 云希 `zh-CN-YunxiNeural` +30%）+ 屏上聊天对白（不配音）+ 合成配乐/音效；37 句 ≈920 字。
- 运行环境：沿用 v01/v02 的 motion-showreel 管线（确定性 Canvas `render(t)`）；复用 `motion/fx/fx-lab/burp-kit/phone-kit/authz-kit/scene-kit`。

合规：Burp 仅事实性对照（Community 不保存工程、Intruder 限速、无内置越权判决、手机需手动代理+证书、Android 7+ 默认不信任用户证书）；片中 Burp 为原创抽象灰窗，不含其界面/商标素材；聊天与客户均虚构；不虚构数据指标；结尾保留「Burp 仍是标杆」。

## 结构（144 小节 = 360.0s）

| 幕 | 秒 | 时钟 | 内容 | 聊天（≤3 条） | 模块卡 |
|---|---|---|---|---|---|
| A0 接单 | 0–25 | 10:02 | 群聊派单 + 文件卡；12.0 抽象 Burp 灰窗弹起；18.6 toast「24 小时交付」 | 急单 / 需求清单.pdf / 收到 | — |
| A1 抓包与历史 | 25–60 | 10:47 | 误关 Burp → 「此版本不保存工程」→ 叮咚同位置替换；本地工程/历史；结论 01 | 早上抓的包发我看看？/ ……没了。 | 49.6 HTTP 历史 |
| A2 拦截 | 60–95 | 15:20→18:40 | 浏览器点单 debug=1；Burp 拦截挂起空转；窗外时钟滚到 18:40；叮咚三视图改包；结论 02 | 先试个 debug=1？ | 84.6 拦截 |
| A3 重放/对比 | 95–130 | 19:10 | 12 个 Repeater 标签找瞎 → 叮咚每发一条记录 + 内联对比；结论 03 | 十二个标签…/ 所以哪个参数变了？ | 119.6 重放 / 报文比较 |
| A4 批量攻击 | 130–170 | 20:30 | 券 ID 枚举；Burp Intruder 限速一格一格 → 叮咚免费满速 + § + 处理链 + 资源池；结论 04 | 券 ID 从 10001 起… / 一千个，两分钟 | 159.6 攻击 |
| A5 越权 | 170–210 | 22:10 | 手工矩阵勾选 + 肉眼判决 → 叮咚三层自动判决 + 四态色标；结论 05 | 普通账号试试… / 越权，三处 | 199.8 权限测试 |
| A6 并发 | 210–250 | 23:40 | 终端顺序发送 → 叮咚 Hammer VU/管道/Go/模板/实时表；结论 06 | 明早八点秒杀… / 一万请求，全过 | 233.6 并发测试 |
| A7 插件三连 | 250–285 | 01:35 | 三块插件卡被金笔划掉 → WS 帧流 / Mock / 会话 三连快剪；三个插件全省了 | 你到底还要装几个插件？/ 这三个，都不装了 | 273.6 WebSocket / Mock / 会话 |
| A8 手机联动 | 285–330 | 04:20 | H5 只能从手机抓；安卓代理/证书/不信任三卡打叉 → 扫码 + CA + VPN + 手机请求实时进桌面；结论 08 | App 里的 H5… / 手机流量进电脑了？ | 316.6 移动端联动 |
| A9 交付 | 330–360 | 09:30 | 报告导出（HTML/MD）+「过。」→ 3×3 工作台 → 44s 白场落版 + 八图标 | 过。 | 阵列替代 |

- 任务栏常驻：左侧聊天/叮咚图标 + 「叮咚 · N」模块金点；右侧时钟 + 「距交付 HH:MM」倒计时。
- 桌面光效随时段变化：day / dusk / night / dawn / morning；A2 内时钟 15:20→18:40 滚动。
- 聊天密度契约：全片 19 条气泡 + 1 文件卡；每幕 ≤3 条；单条 ≤14 汉字（硬上限 18）；
  相邻气泡 ≥1.4s；气泡停留 ≥2.2s；VO 与气泡不同时进（≥0.6s）；聊天「推近」= 窗口宽度 600→1020 重排（非位图缩放）。
- 模块仪式：「于是它成了叮咚的模块」只在 A1 完整读出一次，后续 VO 说「模块 N：X」，由金卡 + 铃音承担。

## 旁白（37 句 / ≈920 字）

见 `copy.js` 的 `VO[]`（at = 起点秒、max = 槽位上限）。云希 +30%（实测 4.7–5.2 字/秒）下 37 句一次全部落槽；
超槽规则：先提语速重合成，仍超则删字（只删不加）。
「叮—咚」模块动机八连升：C5-A4 → D5-B4 → E5-C5 → F5-D5 → G5-E5 → A5-F5 → B5-G5 → C6-A5；落版 C6-G5。

## 视觉系统

- `screenworld.js`：深色桌面壁纸（冷灰蓝渐变 + 3% 网格 + 蓝光晕 + 暗角，多时段）、任务栏（时钟/倒计时/模块金点）、
  通用窗口 chrome（深色，46px 标题栏 + 可选页签）、通知 toast、时间章。
  灰阶锁冷色 h≈205–225：`#05070A/#0B0F14/#111720/#161E28/#1E2733/#2A3442`；文字 `#E7EBF1/#A3ADBB/#6E7A89`；
  蓝 `#3B82F6/#60A5FA`、绿 `#3FBF8F`、红 `#E5484D`、黄仅 `#FACC15`；**金 `#C9A45C/#E8C97A` 只进实验记录层**
  （模块卡/金笔/贴纸/铃波/任务栏模块点），桌面 chrome 零大面积金。
- `chat-kit.js`：虚构项目群「启源电商 · 交付群」——置顶「24 小时交付」蓝条、左右气泡（27px）、
  头像字母块、文件卡、正在输入三点、输入框逐字、已读回执；消息按 t 过滤并滚动跟随；宽度可变重排。
- `module-card.js`：340×208 白卡金双线 + 图标砖 76 + 眉标「于是它成了叮咚的模块」+ 模块名（长名自适应降字号）+ 模块 N / 08；
  八枚几何图标 + Finale 3×3 工作台（8 模块 + 「更多」）。
- `cursor.js`、`product-kit.js`（截图窗眉/终端/历史列表/Hammer 面板/Burp 三道具）、`burp-kit.js`（抽象 Burp 灰窗 + 忍点标签）、
  `phone-kit.js`（手机三屏 + 扫码弹窗）、`authz-kit.js`（权限示意板，带 `timeShift`）。
- 世界层统一 1920 设计空间绘制后整体缩放；聊天使用离屏画布合成整体淡出（组件内部会改写 globalAlpha）。

## 素材

- 截图：`tutorial-capture/intercept/repeater/intruder`、`hammer`、`websocket`、`mock`、`session`（1440×900，项目自有）。
- 图标：`design/app-icon/setD/final/master-ink.png`。
- 字体：Inter（OFL）、Noto Sans SC 子集（411 字）、JetBrains Mono 子集。
- Burp 相关：原创抽象灰窗，不含其界面/商标素材；聊天应用为虚构。

## 构建与验收

```bash
# 依赖：promo/.venv（edge-tts）；motion-showreel setup 已装
# 字体（copy.js 改字后必须重跑）
http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890 sh promo/scripts/make-cjk-subset.sh promo/v03-days
node promo/scripts/check-fonts.mjs promo/v03-days

# 旁白（37 句；时长自动取 timeline.DUR）
sh promo/scripts/make-vo.sh promo/v03-days zh-CN-YunxiNeural +30% main

# 音乐 + 音效 + 混音（360s，一次通过；OOM 预案：拆 0–250 / 250–360 后直拼）
sh promo/scripts/make-audio.sh promo/v03-days

# 粗剪（540p）
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v03-days --size 960x540 --fps 30 \
  --audio promo/v03-days/audio/final.wav --out promo/v03-days/out/draft.mp4 --subframes 1 --workers 6

# 正式片（分章持久构建；--out 需绝对路径，相对路径会按 manifest 根二次拼接）
node ~/.qoder/skills/motion-showreel/scripts/build-long.mjs promo/v03-days/chapters.json \
  --out "$PWD/promo/v03-days/out/final.256.mp4" --cache .showreel-cache --skip-qa
# 交付换轨：ffmpeg 原生 AAC 256k 会把 bass 重的母带真峰值抬 ~2.6dB（超出 −1 dBTP），
# 视频流直拷、音频改 384k AAC（实测 TP −3.4 / I −15.0，均在阈值内）
ffmpeg -v error -y -i promo/v03-days/out/final.256.mp4 -i promo/v03-days/audio/final.wav \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 384k -movflags +faststart -t 360 promo/v03-days/out/final.mp4
node ~/.qoder/skills/motion-showreel/scripts/inspect.mjs qa promo/v03-days/out/final.mp4 \
  --out promo/v03-days/qa/final --expect-size 1920x1080 --expect-fps 30 --audio required --expect-duration 360
# 兜底单遍：cd promo/v03-days && sh build.sh --subframes 4 --dpr 1.5 --grain 2 --workers 4

# 封面 / poster / 审计（audit 范围自动取 DUR）
sh promo/scripts/cover.sh promo/v03-days
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v03-days --poster 351.0
sh promo/scripts/audit.sh promo/v03-days
```

- 技术验收：1920×1080 / 30fps / **360.000s** / 音轨 / 无黑帧 / −14±1.5 LUFS / TP ≤ −1 dBTP / 确定性 / narration check 全 PASS。
- audit 五段：源码色值、设计层禁色（?audit=1 遮截图/logo/手机屏，1.0s 步长）、check-motion（9 切点带速、放大 ≤1.30、末镜持续运动）、成片抽查。
- text-check：聊天气泡/模块卡/金章 ≥25px 不允许辩解；截图内小字按截图级标注人工放行。

## 约定与风险

- 交付音量：`make-audio.sh` 在混音后追加 TP −4.5 母带（实测 I ≈ −15.0 LUFS）；最终封装必须按上方 384k 换轨，256k AAC 会因 bass 过冲顶破真峰值。

- 文案只在 `copy.js`（含 `CHAT` 数据与 `VO`）；改字后重跑字体子集。
- 聊天可读性优先：每幕 ≤3 条、单条 ≤14 字、停留 ≥2.2s；VO 不与气泡同时进。
- 深色桌面禁色：灰阶锁冷色；金色只进实验记录层；新增色先跑 `check-palette --source`。
- Burp 对照只讲公开事实；新增对照文案按合规清单复核。
- 6 分钟渲染：正式用分章构建（10 章），单章失败可单独重渲；粗剪先定稿再出正式片。
- `seg` 等时间函数调用必须显式传 `t`（本项目曾因漏参导致聊天淡出失效）。
