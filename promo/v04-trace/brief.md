# Brief — v04《留痕》

## 需求

- 用户认为 v03 的剧情推进与「转功能」仍生硬；要求另做一版，转折平滑自然，借鉴《网络谜踪》的剧本设计。
- 已拍板：**9:30（570.000s）** · 极简旁白（10 句）· 视频通话小窗（抽象头像/声波/字幕）· 中段由「自家人的疏漏」反转。
- 形式：纯屏幕叙事；一个正在发生的案子驱动所有功能；每次发现由上一屏动作触发；红鲱鱼→反转；无章节卡、无模块金卡。

## 故事

大促前夜（21:38–05:40），安全工程师周野替老客户云杉商城做上线前最后排查。一张被外包预热页泄露的测试券码 `RACE2026` 在高并发下被反复核销；他先怀疑测试号被盗（红鲱鱼），最终在预热页源码里看到券码与测试 token——门是从里面开的。林工承认外包页没撤；手机扫码复现、并发证明、修复验证、导出排查记录；天亮和解。

- 人物：周野（三年前因旧工具崩溃丢证据背锅，自建叮咚）；林工（云杉运营负责人，隐瞒外包预热页）；阿泽（群聊一句「这什么工具？自己攒的」，完成揭示，不上通话）。
- 片名：《留痕》副题「大促前夜」；落版句：**把每一次排查，都留在本地。**

## 结构（96 BPM × 228 小节 = 570.000s，11 章）

| 秒 | 画面 | 真实功能/素材 |
|---|---|---|
| 0–25 | 三年前旧工具「工程未保存」→ 来电 ring | 抽象旧工具（无商标） |
| 25–77.5 | 接通转 PiP；群聊；打开本地工程/代理；商城下单；历史与 WS 基线；40 标题《留痕》 | 真实历史、WS 截图；虚构客户商城页（绘制，产品名/价格取自靶场） |
| 77.5–122.5 | 领券异常：过滤 coupon；同券多条 200；日志 12 条 applied；拦截请求（token 打码） | real4-history / real4-logs / 绘制请求卡 |
| 122.5–167.5 | 误判：测试号被盗？单发/日志对照；通话「是不是黑产」 | 绘制请求卡 + 真实日志 |
| 167.5–232.5 | 预热页 → 源码：RACE2026 + 测试 token + TODO；通话承认；VO3 | 真实预热页与源码（源码重绘、token 打码） |
| 232.5–297.5 | 通话 stage：页面还在发券；先留证据；转手机 | call stage |
| 297.5–342.5 | 叮咚手机配对 QR → 手机领券 → H5 请求落桌面历史 | phone-kit + 真机页面截图 |
| 342.5–397.5 | 12 路并发 12 次成功 → 日志多条核销 → 修复版 1 成功 11 拒绝；阿泽揭示 | real4-hammer / real4-logs / real4-hammer-safe |
| 397.5–447.5 | 排查记录（时间线 + 12/12 与 1/12）→ 天光 → 群「过。」 | 真实数据（evidence.js） |
| 447.5–505 | 通话 stage 和解；挂断；本地工程已保存 | call stage |
| 505–570 | 关窗，历史仍在；金句；550–570 白场落版 | real4-history；logo/八图标 |

## 旁白（10 句）

`copy.js` 的 `VO[]`；云希 +30%。片中仅 3 句（222 反转 / 393 并发 / 447 天光），其余靠通话字幕、聊天、源码与通知。

## 真实舞台（可复现）

- `shop.yunshan.test` 单域名：`/preheat` 预热页（自建客户端页，XHR 打真实领券接口）、`/api/coupon/*` → raceTrackLab v0.2.4（先查后改 + 50ms 窗口）、其余 → perf-shop。
- 80 端口：Go 反向代理（`promo/scripts/v04-stage/stageproxy`）跑在 Docker 容器内，`-p 80:8080` 发布；perf-shop 0.0.0.0:18080，raceTrackLab :5000，预热页由代理直接服务。
- 真实数据：同券 12 路并发 12 次成功、日志 12 条 applied；修复版 1 成功 + 11 拒绝；`evidence.js` 记录（不手写）。
- 拍摄：叮咚隔离数据目录 + 调试桥 + 8888 代理；Chrome CDP 截取历史/日志/拦截/重放/并发结果；`ws-probe` 抓 WS；手机页以 390×844 真机页面截图置入手机框；token 一律截断。
- 合规：预热页是虚构客户活动页；源码/请求中的测试 token 打码；右下与落版保留「剧情演绎 · 本地靶场（云杉商城）· 非真实网站」；不虚构数据指标。

## 组件

- `call-kit.js`：ring / pip / stage / pill 四态 + 抽象头像 + 18 根声波 + 全局字幕。
- `acts/`：cold / baseline / anomaly(+redherring) / reversal(+confession) / phone / proof / deliver(+report/reconcile/close/endcard)。
- 复用 v03：motion、scene-kit、product-kit、chat-kit、screenworld、phone-kit、fx-lab、interactions、字体/VO/音频/构建脚本。
- 相机：10 切点全带 whip；入镜 ≥250px/s、出场 ≥300px/s；有效放大 ≤1.30；落版持续运动。

## 构建

```bash
http_proxy=http://127.0.0.1:7890 https_proxy=... sh promo/scripts/make-cjk-subset.sh promo/v04-trace
sh promo/scripts/make-vo.sh promo/v04-trace zh-CN-YunxiNeural +30% main
sh promo/scripts/make-audio.sh promo/v04-trace
node ~/.qoder/skills/motion-showreel/scripts/render.mjs promo/v04-trace --out .../out/draft-540.mp4 --size 960x540 --audio .../audio/final.wav
node ~/.qoder/skills/motion-showreel/scripts/build-long.mjs promo/v04-trace/chapters.json --out "$PWD/promo/v04-trace/out/final.256.mp4" --cache "$PWD/promo/v04-trace/.showreel-cache" --skip-qa
ffmpeg -v error -y -i final.256.mp4 -i audio/final.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 384k -movflags +faststart -t 570 out/final.mp4
node ~/.qoder/skills/motion-showreel/scripts/inspect.mjs qa out/final.mp4 --expect-duration 570 ...
sh promo/scripts/audit.sh promo/v04-trace
sh promo/scripts/cover.sh promo/v04-trace
```

## 风险

- raceTrackLab 券码一次性：每轮 reset；真实数值由脚本生成；截图 token 打码。
- 80 端口依赖 Docker 发布；hosts 只加 shop.yunshan.test（沿用 v03 脚本）。
- 绘制商城页为虚构客户页面；所有接口/日志来自真实靶场。
- 9:30 尾部 505–570 为收束+落版；粗剪若拖，优先压缩关窗段，落版不早于 550。
