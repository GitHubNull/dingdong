# Brief — v03-days《交付倒计时》（软广版 8:00）

## 需求（inputs）

- 产品：叮咚（Dingdong）— HTTP(S) 抓包 / 拦截 / 重放安全测试工作台；移动端 Flutter App（墨夜金钟）与桌面联动。
- 目标：**8:00.0**（96 BPM × 192 小节）超长推广片，16:9 · 1920×1080 · 30fps；交付 MP4 + 可编辑源码 + poster + 三尺寸封面。
- 形式：**纯屏幕叙事短剧**（类似《网络谜踪》）：全片只有深色桌面、群聊、浏览器、终端、Burp 抽象灰窗与叮咚界面；
  无生活场景、无人物出镜。**剧情软广**——先讲一个真实的交付夜，功能在故事里自己长出来。
- 故事线：交付倒计时 24 小时（虚构电商客户「云杉商城」）。每一幕：聊天/屏幕里的痛点发生 → 用老工具狼狈应对 →
  换上自己攒的工具 → 桌面便签写下一条「不想再忍的事」并打勾（任务栏「叮咚 · N」同步生长）。
  中段由阿泽的追问完成揭示：「这什么工具？」「自己攒的。」「攒的？」「嗯，忍出来的。」——不喊口号、不弹模块金卡。
- 声音：单人旁白（edge-tts 云希 `zh-CN-YunxiNeural` +30%）+ 屏上聊天对白（不配音）+ 合成配乐/音效；70 句。
- 运行环境：沿用 v01/v02 的 motion-showreel 管线（确定性 Canvas `render(t)`）。

合规：Burp 仅事实性对照（Community 不保存工程、Intruder 限速、无内置越权判决、手机需手动代理+证书）；
片中 Burp 为原创抽象灰窗，不含其界面/商标素材；聊天与客户均虚构；不虚构数据指标。

## 结构（192 小节 = 480.0s）

| 幕 | 秒 | 时钟 | 剧情与画面 | 便签落笔 |
|---|---|---|---|---|
| A0 接单 | 0–40 | 10:02 | 群里派单 + 需求清单.pdf；17.0 打开用了很多年的老工具；26 起 Proxy 请求计数 | — |
| A1 抓包与历史 | 40–90 | 10:47 | 手滑关窗 → 「此版本不保存工程」→ 流量说没就没；56 重开为空；66 叮咚历史接管，本地工程已保存 | 82 历史，得留住 |
| A2 拦截 | 90–140 | 15:20→18:40 | debug=1 被 Burp 挂起一整个下午；窗外时钟滚到 18:40；126 叮咚拦截三视图，改包放行，30 秒自动放行 | 136 请求，不能等人 |
| A3 重放/对比 | 140–195 | 21:10 | 12 个 Repeater 标签找瞎；162 叮咚每发一条就是一条记录，两次响应并排对比 | 186 每次发送，都留痕 |
| A4 批量攻击 | 195–250 | 22:40 | Burp Intruder 一格一格数豆子 + 升级提示；210 叮咚 § 位置 / 四种打法 / 处理链；「自己攒的」揭示 | 244 批量，别手点 |
| A5 越权 | 250–305 | 02:05 | 手工权限矩阵勾到眼花、判决靠肉眼；272 叮咚基准报文换身份，三层判决红绿黄灰 | 298 判决，别靠肉眼 |
| A6 并发 | 305–355 | 03:10 | 慢速脚本一条条发测不出并发；312 终端 → 318 叮咚 Hammer VU/管道/实时结果，一万请求零超时 | 348 压测，别一条条发 |
| A7 插件 | 355–400 | 03:40 | 三块插件卡被金笔划掉；WebSocket / Mock / 会话三连快剪，全部住在同一个窗口 | 388 工具，别装一堆 |
| A8 手机 | 400–455 | 04:50 | 手动代理/装证书/安卓不信任三卡打叉；扫码 + CA 指纹 + VPN，手机请求实时落进桌面历史 | 448 手机，也得能测 |
| A9 交付 | 455–480 | 08:50 | 报告导出（HTML/Markdown）→「过。」→ 便签特写收束 → 白场落版 + 八图标 | 8/8 已解决 |

- 任务栏常驻：聊天/叮咚图标 +「叮咚 · N」金点（N = 已打勾便签数，0→8）；右侧时钟 +「距交付 HH:MM」倒计时。
- 桌面便签常驻左下「不想再忍的事」：8 行随幕落笔、金勾、终场「已解决」章；465.8s 起全屏特写后收进抽屉。
- 页签生长：每一幕的叮咚窗口标题栏页签逐幕累积（历史 → 拦截 → 重放 → 攻击 → 并发 → 会话），替代模块金卡。
- 聊天：40 条消息驱动剧情；4 处推近（13.6–17.6 接单 / 117.6–122.2 页面卡住了？/ 387.6–392 手机也看看 / 461.4–465.4「过。」）。
- 桌面光效随时段变化：day / dusk / night / dawn / morning；A2 内时钟 15:20→18:40 切换。

## 旁白（70 句）

见 `copy.js` 的 `VO[]`（at = 起点秒、max = 槽位上限）。云希 +30% 下全部落槽；超槽规则：先提语速重合成，
仍超则删字（只删不加）。「叮—咚」模块动机八连升 C5-A4 → … → C6-A5，与便签打勾同步；落版 C6-G5。

## 视觉系统

- `screenworld.js`：深色桌面壁纸（冷灰蓝渐变 + 3% 网格 + 蓝光晕 + 暗角，多时段）、任务栏（时钟/倒计时/模块金点）、
  通用窗口 chrome、通知 toast、时间章、**桌面便签 `drawSticky`**（600×248 常驻，可放大做终场特写）。
- `chat-kit.js`：虚构项目群「云杉商城 · 交付群」——置顶「24 小时交付」、气泡、文件卡、正在输入、输入逐字、滚动跟随；
  宽度可变重排（600→1020）。
- `product-kit.js`：真实截图玻璃卡 + 深色窗眉 + 页签、终端、手机历史列表、Hammer 面板、Burp 三道具。
- `burp-kit.js`：原创抽象 Burp 灰窗；`phone-kit.js`：手机三屏 + 扫码弹窗；`authz-kit.js`：权限示意板（右上「界面示意」）。
- 世界层统一 1920 设计空间绘制后整体缩放；聊天使用离屏画布合成整体淡出（组件内部会改写 globalAlpha）。
- 灰阶锁冷色 h≈205–225；金 `#C9A45C/#E8C97A` 只进仪式层（便签勾/贴纸/铃波/任务栏点）。

## 素材（真实靶场实拍）

- 截图均为 `tools/perf-shop`（云杉商城）真实运行时的叮咚界面实拍（1440×900，`assets/real-*.png`）：
  `real-history` / `real-intercept`（挂起真实请求并编辑 `?debug=1`）/ `real-repeater` / `real-intruder` /
  `real-hammer` / `real-websocket`（`/api/ws/live|support`）/ `real-mock` / `real-session`（真实下单报文 8 字段）。
- 拍摄方法：靶场在临时目录运行（`/tmp/perf-shop-run`，HTTP realistic，`shop.yunshan.test:80`），
  `scripts/perf-shop-hosts.sh enable|disable` 管理本地域名映射（含备份与还原），叮咚以隔离数据目录 +
  Web 调试桥运行；WS 用靶场自带 `ws-probe --proxy 127.0.0.1:8888`。
- 声明：画面右下常驻、落版页与封面均标注「剧情演绎 · 本地靶场（云杉商城）· 非真实网站」。
- 图标：`design/app-icon/setD/final/master-ink.png`；字体：Inter + Noto Sans SC 子集 + JetBrains Mono 子集。

## 构建与验收

```bash
# 依赖：promo/.venv（edge-tts）
# 字体（copy.js 改字后必须重跑）
http_proxy=http://127.0.0.1:7890 https_proxy=http://127.0.0.1:7890 sh promo/scripts/make-cjk-subset.sh promo/v03-days
node promo/scripts/check-fonts.mjs promo/v03-days

# 旁白（70 句；时长自动取 timeline.DUR）
sh promo/scripts/make-vo.sh promo/v03-days zh-CN-YunxiNeural +30% main

# 音乐 + 音效 + 混音（480s，TP −4.5 母带）
sh promo/scripts/make-audio.sh promo/v03-days

# 粗剪（540p）
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v03-days --size 960x540 --fps 30 \
  --audio promo/v03-days/audio/final.wav --out promo/v03-days/out/draft-540.mp4 --workers 4

# 正式片（分章持久构建；--out 需绝对路径）
node ~/.qoder/skills/motion-showreel/scripts/build-long.mjs promo/v03-days/chapters.json \
  --out "$PWD/promo/v03-days/out/final.256.mp4" --cache .showreel-cache --skip-qa
# 交付换轨：AAC 256k 会把真峰值抬 ~2.6dB；视频直拷 + 384k AAC（实测 TP −3.4 / I −15.0）
ffmpeg -v error -y -i promo/v03-days/out/final.256.mp4 -i promo/v03-days/audio/final.wav \
  -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 384k -movflags +faststart -t 480 promo/v03-days/out/final.mp4
node ~/.qoder/skills/motion-showreel/scripts/inspect.mjs qa promo/v03-days/out/final.mp4 \
  --out promo/v03-days/qa/final --expect-size 1920x1080 --expect-fps 30 --audio required --expect-duration 480

# 封面 / poster / 审计（audit 范围自动取 DUR）
sh promo/scripts/cover.sh promo/v03-days
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v03-days --poster 478.2
sh promo/scripts/audit.sh promo/v03-days
```

- 技术验收：1920×1080 / 30fps / **480.000s** / 音轨 / 无黑帧 / −14±1.5 LUFS / TP ≤ −1 dBTP / 确定性 / narration check 全 PASS。
- audit 五段：源码色值、设计层禁色（?audit=1 遮截图/logo/手机屏，1.0s 步长）、check-motion、成片抽查。

## 约定与风险

- 文案只在 `copy.js`（`CHAT` / `COPY` / `VO`）；改字后重跑字体子集。
- 聊天是剧情触发器：VO 不复述聊天原句（避免「配音 + 字幕」重复）；每幕一个痛点、一次解决、一条便签。
- 深色桌面禁色：灰阶锁冷色；金色只进仪式层；新增色先跑 `check-palette --source`。
- 全屏便签特写在 finale act 内绘制（深色底 + 特写 + 余温），场景层在 465.2s 淡出聊天、465.8s 起隐藏任务栏/声明。
- Burp 对照只讲公开事实；新增对照文案按合规清单复核。
- 8 分钟渲染：正式用分章构建（10 章），单章失败可单独重渲；粗剪定稿再出正式片。
- `seg` 等时间函数调用必须显式传 `t`（本项目曾因漏参导致聊天淡出失效）。
