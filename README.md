# 叮咚 (Dingdong)

<p align="center">
  <img src="doc/assets/dingdong-banner-zh.png" alt="叮咚 Dingdong — 一体化 HTTP(S) 安全测试工作台" width="100%">
</p>

<p align="center"><strong>跨平台 HTTP(S) 代理抓包 · 拦截 · 重放 · 攻击的一体化安全测试工作台（仅限已获授权目标）</strong></p>

<p align="center">
  <a href="#功能">功能</a> •
  <a href="#界面预览">界面预览</a> •
  <a href="#构建与运行">构建与运行</a> •
  <a href="#使用">使用</a> •
  <a href="#文档">文档</a>
</p>

- 后端：Tauri v2 + Rust（MITM 代理、SQLite、拦截、重放、攻击、插件、日志）
- 前端：Vue 3 + TypeScript + Vite + Tailwind CSS
- 平台：Linux（实测打包 `.deb`）；Windows/macOS 代码已按平台实现，未产出安装包

当前版本 **1.49.0**（2026-12-26）。

## 功能

- 项目工程文件：启动自动创建临时 `.ddproj`（默认 `~/.dingdong/projects/`，文件名用本地时间）；
  新建/打开/保存/另存为、跨机打开继续查看/编辑；工程内含抓包 SQLite、项目级 YAML 配置与
  Repeater 会话，SHA-256 校验、`.bak` 备份、锁定与崩溃恢复
- HTTP/HTTPS MITM 抓包，支持同时监听多条 `host:port`；内置固定根 CA（ECDSA P-256，
  设备安装一次长期有效），按域名动态签发 ECDSA 站点证书
- 实时请求/响应列表与详情：原始 / 美化 / 十六进制 / 渲染视图、查找栏、
  等宽字体（设置 → 用户界面 → 报文编辑器）、行号、复制与下载；双击表格行可打开独立的「HTTP 报文详情」弹窗
- 分页、URL/方法/主机/状态快速过滤、列配置、备注与颜色标记、别名/序号列/多选
- 高级过滤弹窗：响应、URL/Body 参数、MIME、状态表达式、扩展名、备注、高亮颜色、
  监听端口、时间与大小条件，以及多字段正则/大小写/全词/正反向搜索；「过滤设置」与
  「Go 脚本」按 Apply 时当前页签互斥生效
- 独立「目标 → 目标域」页面：Include/Exclude、子域，以及 Protocol / Host or IP range /
  Port / File 高级规则；Scope 影响历史过滤、脚本 `InScope`，以及拦截的 Scope 条件
- Go 脚本过滤与脚本库：`func matches(item *HistoryItem) bool`，CodeMirror 6 高亮与
  `HistoryItem` 字段补全，单条快速启用（允许全停）、编译缓存、超时、取消与失败重试
- Go 子进程插件系统：`preSend`/`postReceive` 代理改写、`decode`/`encode` 加解密回路、
  `annotate` 打标、`lifecycle`、`passive` 被动分析；右侧「插件」栏入口 + 插件自掌控工作区
  （沙箱 iframe / 兜底配置表单）、管理页启停/优先级/重载/只读元数据，输出默认进全局日志
- 应用日志系统：录制开关与时长、实时刷新、搜索/级别/时间过滤、语法高亮、行号、
  导出 `.log`/`.csv`；录制开启时写 SQLite `app_logs` 与可选滚动文件
- 表格工具：当前页导出 XLSX（全部或选中行）、当前页表格截图（另存 PNG / 复制到
  系统剪贴板）、大窗口表格概览（自带搜索过滤、列配置、序号列/多选开关、全屏切换、
  分页与本页导出/截图）；报文区可截图当前正文可视区
- 拦截队列：HTTP / WebSocket / 响应条目共用 Forward / Drop / Modify，30 秒未处理自动放行；
  Burp 式请求/响应规则表（正则、And/Or、排序）、WS 方向与 Scope 开关、Content-Length 自动更新
- WebSocket 抓包与拦截：握手（升级 GET + 合成 101）入 HTTP 历史，全帧（text/binary/
  ping/pong/close）入库；历史面板按会话/方向/类型筛选，binary 以 Hex 查看；文本/二进制
  数据帧可 Forward / Drop / Modify（30s 超时）、控制帧始终直通
- 流量日志：对标 Burp Logger 的只读页面，捕获过滤器（请求/响应两阶段）与显示过滤器
  （设置 / Go 脚本），报文查找、加载更早、导出/截图，可单条或批量发送到重放器
- 重放：在十六进制视图中双击字节可直接修改报文（二进制正文按原始字节保留），
  重发选中的请求并保存重放历史；当前没有新建或导入请求的界面
- 攻击（对标 Burp Intruder）：Sniper / Battering ram / Pitchfork / Cluster bomb 四种攻击类型，
  行号模板编辑器任意选区标记 § 位置，7 种 payload 与处理链/字符级 URL 编码、资源池三模式
  延迟与自动节流、Grep 逐规则结果列，攻击报文全屏弹窗实时查看
- 并发测试（对标 TurboHammer）：Rust tokio 引擎（VU worker、连接池预连接、HTTP/1.1 管道
  批量、Blast 模式）+ Go 脚本声明并发模型，11 个内置模板（秒杀/优惠券/幂等/限流等竞态
  场景），8 列实时结果表（虚拟滚动、排序、过滤、打标）、统计栏与 HTML/MD 报告导出
- Mock：五种 URL 匹配 + 可选方法，静态响应 / Go 脚本 / 转发上游三种响应模式，逐规则延迟、
  全局开关与规则上限；命中照常入 HTTP 历史并以 `[Mock] <规则名>` 标注，支持「发送到 Mock」
- 会话管理（对标 Burp sessionSwitcher）：多用户会话字段集合（Header/JSON/XML/Form/
  urlencoded 五位置），重放器与攻击通道按总开关/模块范围/作用域自动替换，右键手动替换、
  报文解析五级降级导入、从报文更新四态 diff、YAML 导入导出（含敏感提示，不进设置包）；
  入口在【攻击】右侧，可在设置中关闭
- 编解码器（对标 Burp Decoder 并增强）：Base64/Base64URL、URL、HTML 实体、Hex、Unicode
  转义、Quoted-Printable、Gzip/Zlib/Deflate、JWT 解析、MD5/SHA 系列/CRC32，可视化转换链、
  智能识别链与历史记录，纯前端零 IPC
- 报文比较（对标 Burp Comparer 并增强）：词 / 行 / 字节三档对比、双侧多候选点选实时出结果、
  相似度徽标与字节档差异区间表，各列表右键「发送到比较」联动
- 站点地图：「目标 → 站点地图」按域名/目录聚合全量历史，节点请求列表可打开报文详情
- 代理自动化（对标 Burp Proxy settings）：响应修改 9 开关（隐藏字段反隐藏、去 JS 校验、
  HTTPS 链接降级等）、HTTP/WS 匹配替换规则表（正则/字面量、7 类作用项）、TLS 直通列表、
  Misc 杂项（HTTP/1.0 改写、剥 Proxy-*/WS 扩展头、请求/响应解压、抑制错误页、不入历史）
- 网络设置（Burp Network 四页）：上游代理规则与链式代理、SOCKS5、DNS 覆盖、超时、
  TLS 版本/套件/客户端证书、Basic/Digest/NTLM 平台认证（凭据弹窗应答）
- 证书管理：查看内置固定 CA 信息、浏览器下载页（`http://dingdong/`）、一键安装到
  系统/NSS 信任存储（私钥随程序分发，仅用于授权测试设备）
- 快捷键系统：应用内快捷键 + 逐条系统全局热键，设置页录制绑定、冲突检测与恢复默认
- 多语言：界面默认中文，可在设置中切换英文
- 内置字体：Sarasa Mono SC（等距更纱黑体 SC，SIL OFL 1.1）随包分发，界面与报文默认
  使用——西文严格等宽且 `O/o/0/1/l/I` 区分明确，中文为思源黑体字形，离线可用；
  桌面端与移动端 App 同款
- 移动端扫码代理配置：状态栏生成 `dingdong-proxy://` 二维码（含局域网地址与 CA 指纹），
  配套 Android 客户端（`src/mobile` 子模块）扫码即连，支持 VPN 隧道全量转发；
  内置 CLI 控制服务（默认 `17893`）与宿主端 `dingdong-mobile-cli`（`src/mobile/tools/cli/`），
  支持 AI 编程代理经 ADB 转发或局域网远程完成安装、配置、CA/VPN 启停、分流与诊断日志导出
- 帮助与关于：内置 7 章图文使用教程（中英双语、真实截图）与软件信息弹窗；
  教程页脚可随时重看首次新手引导
- 新手引导：首次启动（含升级后首次）自动播放 6 步交互式引导（欢迎 → 启动代理 → 证书
  管理 → HTTP 历史 → 拦截 → 重放），只导航不代操作，完成/跳过持久化到 `config/ui.yaml`
- 启动提示音：主界面就绪后播放一次（Web Audio 实时合成，无音频资产；`moyeBell` /
  `clearDingdong` / `nightChime` 三预设均为 5.3–6.0 秒，设置 → 用户界面 → 显示与语言可关闭、换预设与试听）
- 顶部状态栏控制代理启停与监听配置；左右侧栏、顶部状态栏均可完全收放
- 设置：5 组 19 页（工具/项目/网络/用户界面/套件）全部真实；【全部/用户/项目】标签 +
  【全部展开/全部收缩】；目标域、拦截规则、代理自动化、Mock、流量日志支持页内切换
  用户级/项目级（项目覆盖用户，可清除回退）；YAML 设置包导入导出（先整份校验、
  失败零改动、逆序回滚）

## 界面预览

**HTTP 抓包与报文详情** —— 实时历史列表 + 原始 / 美化 / 十六进制 / 渲染四视图

<p align="center"><img src="doc/assets/screenshots/main-capture.png" alt="HTTP 抓包与报文详情" width="100%"></p>

**高级过滤** —— 状态/长度/时间条件、多字段正文搜索、Scope 与 Go 脚本

<p align="center"><img src="doc/assets/screenshots/filter.png" alt="高级过滤" width="100%"></p>

**拦截改包** —— 请求/响应/WS 帧统一队列，Burp 式规则表，内联编辑后转发

<p align="center"><img src="doc/assets/screenshots/intercept.png" alt="拦截改包" width="100%"></p>

**重放器** —— 三视图编辑、重放历史与响应对比

<p align="center"><img src="doc/assets/screenshots/repeater.png" alt="重放器" width="100%"></p>

**攻击（Intruder）** —— § 位置模板、四种攻击类型、实时结果与载荷统计

<p align="center"><img src="doc/assets/screenshots/intruder.png" alt="攻击 Intruder" width="100%"></p>

**并发测试（Hammer）** —— Go 脚本声明并发模型，实时结果表与打标，竞态/超卖检测

<p align="center"><img src="doc/assets/screenshots/hammer.png" alt="并发测试 Hammer" width="100%"></p>

**WebSocket 历史** —— 上层会话列表 + 所选会话消息帧 + 帧详情三区布局，方向/类型过滤与内置查找

<p align="center"><img src="doc/assets/screenshots/websocket.png" alt="WebSocket 历史" width="100%"></p>

**流量日志** —— 对标 Burp Logger 的只读流量档案，捕获/显示双过滤器

<p align="center"><img src="doc/assets/screenshots/traffic.png" alt="流量日志" width="100%"></p>

**Mock** —— 静态 / Go 脚本 / 转发三种响应，命中照常入库标注

<p align="center"><img src="doc/assets/screenshots/mock.png" alt="Mock 规则" width="100%"></p>

**会话管理** —— 多用户会话字段自动替换，越权/未授权测试利器

<p align="center"><img src="doc/assets/screenshots/session.png" alt="会话管理" width="100%"></p>

**编解码器** —— 可视化转换链与智能识别，JWT/哈希/压缩一站搞定

<p align="center"><img src="doc/assets/screenshots/decoder.png" alt="编解码器" width="100%"></p>

## 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2（声明 2.11.5，锁定 2.12.5） |
| 后端 | Rust 1.97.1 已验证（依赖要求实际 ≥1.86），MITM 代理 `hudsucker 0.25`（启用 `http2`） |
| 前端 | Vue 3（下界 3.3.4，锁定 3.5.44）、TypeScript ~5.1.6、Vite 4.5.14 |
| UI | Tailwind CSS 3.4.17（原子化，不依赖组件库） |
| 字体 | 内置 Sarasa Mono SC 1.0.44（SIL OFL 1.1，400/600/700；界面 + 报文默认，移动端同款） |
| 状态 | 业务 store 为轻量 `reactive` / `ref` 模块；Pinia 2.3.1 仅遗留代码使用 |
| 图标 | `@remixicon/vue`（业务组件按需直接导入） |
| 存储 | SQLite（`rusqlite` bundled，WAL，单写线程） |
| TLS | `rustls` + `rcgen`（内置固定根 CA，ECDSA P-256，叶证书 ECDSA） |
| 重放 | `reqwest`（rustls，不自动解压，30s 超时） |

## 构建与运行

前置：

- Rust 1.86+（已在 1.97.1 验证）、Node 18+、pnpm 10
- webkit2gtk-4.1 / libsoup-3 / GTK3 开发库
- Go 1.20+（使用 Go 脚本过滤或 Go 插件时需要；只用标准库，构建与运行均禁止联网拉取依赖）

```bash
make install                 # pnpm install + cargo fetch（backend + cli）
make dev                     # pnpm tauri dev（窗口 + Vite 热更新）
make build                   # pnpm tauri build --bundles deb
make cli                     # 构建 AI 接入客户端 dingdong-cli（src/cli）
```

**CLI 接入（AI 代理 / 自动化）**：debug 构建默认开启 CLI 控制面（`127.0.0.1:1421`，本机自动发现 token）：

```bash
dingdong-cli doctor          # 自查端点/token/连通/鉴权
dingdong-cli info            # 状态与工程信息
dingdong-cli commands        # 全部 217 条能力命令（/capabilities，含 localOnly 标记）
```

生产构建（release）默认关闭，可在「设置 → 工具 → CLI 接入」显式开启；远程调用必须开启远程访问并
配置 ≥16 字符的远程访问 token（设置页生成/重置，或 `DINGDONG_CLI_TOKEN`），否则拒绝。
详见 `doc/使用/CLI.md`。GitHub Release 附带桌面端三平台 `Dingdong-<tag>-cli-{linux-amd64,windows-x64.exe,macos-universal}`。

移动端同名能力由 `src/mobile/tools/cli/` 的 `dingdong-mobile-cli` 提供（App 内端口 `17893`，51 条命令；
debug APK 默认开启、release 默认关闭，可在 App「设置 → CLI 控制」显式开启；ADB 转发回环免 token，
局域网远程需开启远程开关并配置 ≥16 字符 Bearer token；首次 VPN 授权需手机人工确认一次；
UI↔CLI 对账见 `src/mobile/CLI能力对账.md`）；GitHub Release 附带四平台
`Dingdong-<tag>-mobile-cli-{linux-amd64,windows-x64.exe,macos-amd64,macos-arm64}`：

```bash
cd src/mobile/tools/cli && go build -o /tmp/dingdong-mobile-cli .
/tmp/dingdong-mobile-cli install --apk <app-debug.apk>   # 安装+启动+控制面探活（ADB 转发）
/tmp/dingdong-mobile-cli doctor --deep
/tmp/dingdong-mobile-cli connect                         # 开启 VPN；disconnect 断开
```

开发期仍可在本机浏览器完整调试前端（debug 构建默认已开启，`DINGDONG_WEB_DEBUG=1` 兼容旧用法）：

```bash
DINGDONG_WEB_DEBUG=1 make dev
# 浏览器打开 http://localhost:1420；同一控制面监听 127.0.0.1:1421
# DINGDONG_WEB_DEBUG_PORT 可覆盖端口
```

浏览器调试桥（带 Vite Origin）维持旧 132 条只读白名单、只转发 21 个事件；无 Origin 的 CLI 请求
使用 217 条完整能力注册表（含 33 条 `localOnly` 本地专属：工程生命周期/UI 设置/弹窗/截图/证书安装/
移动端配对等，远程调用返回 403 `local_only`），`watch` 接收全部 30 个事件，每次调用写 `cli_audit` 审计。

产物：`src/backend/target/release/bundle/deb/Dingdong_*_amd64.deb`
（文件名含版本号，以 `src/backend/tauri.conf.json` 为准）。

```bash
sudo dpkg -i src/backend/target/release/bundle/deb/Dingdong_*_amd64.deb
dingdong
```

也可直接解包运行：

```bash
dpkg-deb -x src/backend/target/release/bundle/deb/Dingdong_*_amd64.deb /tmp/dingdong
/tmp/dingdong/usr/bin/dingdong
```

## 使用

> 首次启动（含升级后首次启动）会自动播放一次 6 步新手引导，可按 Escape 跳过；
> 之后在帮助「使用教程」弹窗页脚可随时重看。主界面就绪时会播放一次启动提示音，
> 可在「设置 → 用户界面 → 显示与语言」关闭或更换预设。

1. 启动应用，默认监听 `0.0.0.0:8888`。顶部状态栏的端口灯右侧按钮**单击启停监听**，
   **长按（或右键 / Shift+Enter）**打开监听配置，可添加多条监听地址与端口（如
   `0.0.0.0:8888` + `127.0.0.1:8889`）；运行中保存会立即重启全部监听，失败自动恢复旧配置。
2. 浏览器或终端配置 HTTP/HTTPS 代理为 `127.0.0.1:8888`（或你配置的其他端口）。
3. 打开「设置 → 证书管理」：
   - 点击「浏览器下载证书」会用系统浏览器打开 `http://dingdong/` 下载 CA 证书
     （也可直接访问 `http://127.0.0.1:8888/`）；
   - 点击「安装到系统信任存储」自动写入系统 CA 与浏览器 NSS 用户库（Linux 需要系统授权）。
4. 访问目标站点，请求实时出现在「HTTP 历史」。双击表格行可打开「HTTP 报文详情」弹窗，
   查看请求/响应报文并使用查找、视图切换、截图、复制与下载。
   底部左侧可导出当前页为 XLSX、截图当前页表格；表格头部的表格按钮可打开带搜索过滤的
   大窗口概览，其中的单元格点击只同步主列表选中项，需点关闭按钮退出。
5. 点击「高级过滤」，在当前「过滤设置」或「Go 脚本」页签点击「应用」，只启用该模式；弹窗外
   快速条件仍会继续生效。过滤通过异步远程管线执行，只覆盖当前已加载历史，页脚显示更新中、
   待评估和失败数量并可重试。Go 脚本以当前用户权限运行，不是沙箱，只能运行受信任源码。
6. 底部进入「目标 → 目标域」，维护 Include/Exclude 与高级规则并显式保存。Scope 影响历史
   in-scope 过滤、脚本 `InScope`、拦截规则 URL `Is in target scope` 与 WS「仅拦截 Scope 内
   消息」，不会阻止抓包或重放。
7. 需要篡改时打开「拦截」开关，命中规则会进入队列；可转发原始、转发修改或丢弃。规则保存
   到工程 `config/intercept.yaml` v2（缺失继承用户级），随工程持久化。
8. 右键请求选择「发送到重放器」，在「重放」页把选中请求原样发送，查看响应与重放历史。
9. 需要扩展能力时打开「插件」页，导入 Go 插件并启用；插件是受信任本地代码，不是沙箱。
10. 需要查看应用运行日志时打开「日志」页，开启录制；录制关闭期间日志不会入库/写文件。

> Linux 上双击 `.crt` 只会打开查看器，不会导入信任存储，请使用应用内一键安装。
> Firefox 使用独立证书库，需要在浏览器设置中手动导入。

## 数据与路径

| 内容 | 路径 |
|---|---|
| 工程文件 | 默认 `~/.dingdong/projects/<本地时间>.ddproj`（目录/文件名模板可配置） |
| 当前工程工作目录 | `app_data_dir()/projects/work/<uuid>/`（运行期；退出清理，崩溃恢复） |
| 工程用户设置 | `app_data_dir()/config/projects.yaml` |
| 数据库 | 当前工程 `data/dingdong.db` |
| 根 CA | `app_data_dir()/certs/ca.crt`、`ca.key`（内置固定 CA 落盘副本；旧 CA 备份为 `.bak`） |
| 监听配置 | `app_data_dir()/config/proxy.yaml`（多条监听地址/端口） |
| 网络设置 | `app_data_dir()/config/network.yaml`（连接/HTTP/TLS/DNS） |
| 界面设置 | `app_data_dir()/config/ui.yaml`（语言、报文等宽字体、入口显隐、重放自动跳转、新手引导标记、启动音效） |
| 快捷键 | `app_data_dir()/config/shortcuts.yaml` |
| 用户级目标域 | `app_data_dir()/config/scope.yaml`（项目级覆盖在工程内） |
| 用户级拦截配置 | `app_data_dir()/config/intercept.yaml`（项目级覆盖在工程内） |
| 用户级流量日志 | `app_data_dir()/config/traffic.yaml`（录制开关 + 捕获过滤器） |
| 用户级 Mock / 代理自动化 | `app_data_dir()/config/mock.yaml`、`proxy_auto.yaml`（项目级覆盖在工程内） |
| 脚本库 | `app_data_dir()/config/request-filter-scripts.yaml` |
| 脚本编译缓存 | `app_data_dir()/config/filter-script-cache/` |
| 插件 | `app_data_dir()/config/plugins.yaml` 与 `config/plugins/<id>/`（含 `plugin.yaml`、`config.yaml`） |
| 插件编译缓存 | `app_data_dir()/config/plugin-cache/` |
| 日志设置/录制 | `app_data_dir()/config/log-settings.yaml`、`log-recording.yaml` |
| 应用日志 | 录制开启时写当前工程 SQLite `app_logs`；启用文件 sink 后滚动写 `logs/`（或配置目录） |

环境变量：

| 变量 | 作用 |
|---|---|
| `DINGDONG_DATA_DIR` | 覆盖应用数据目录 |
| `DINGDONG_AUTOSTART_PROXY=1` | 启动后自动开启代理（自动化验收用） |
| `DINGDONG_PROXY_PORT=8899` | 自动开启时临时只监听 `0.0.0.0:8899`，不改写监听配置 |
| `DINGDONG_AUTOSTART_INTERCEPT=1` | 启动后自动开启拦截 |
| `DINGDONG_CLI=1\|0` | 显式开关 CLI 控制面（debug 默认开、release 默认关） |
| `DINGDONG_CLI_HOST` / `DINGDONG_CLI_PORT` | 覆盖 CLI 监听地址/端口（默认 `127.0.0.1:1421`） |
| `DINGDONG_CLI_REMOTE=1\|0` | 覆盖是否允许远程访问（仍需有效远程访问 token） |
| `DINGDONG_CLI_TOKEN` | 远程访问 token（服务端）/ CLI 客户端调用凭据 |
| `DINGDONG_WEB_DEBUG=1` | 兼容别名：启用旧浏览器调试桥（debug 默认已开启） |
| `DINGDONG_WEB_DEBUG_PORT=1421` | 兼容别名：覆盖控制面端口，仅绑定 loopback |
| `DINGDONG_UPSTREAM_CA` | 为代理上游 TLS 追加信任的 CA 文件（HTTP 与 wss 共用）；不影响重放使用的独立 `reqwest` 客户端 |
| `RUST_LOG` | 调整后端日志级别（默认 info；DEBUG/TRACE 需下调才进入日志系统） |

设置 → 顶部【导入设置】【导出设置】支持 YAML 设置包（`format: dingdong-settings`）：
导出可选全部/仅用户/仅项目；导入先整份预校验，任一非法整体拒绝、零改动，运行期失败
逆序回滚。设置包不含证书/私钥、抓包数据库与最近工程。设置页按 5 组 19 页组织，
页内可切换用户级与项目级（项目覆盖用户，可一键清除回退）。

## 项目结构

```
src/
├─ frontend/                    # Vue 3 前端（package.json、vite.config.ts、index.html）
│  ├─ src/components/           # 布局、请求列表、详情、拦截、重放、设置、目标、日志、插件、ui/
│  ├─ src/composables/          # 过滤、选择、长按、报文查看、Toast 等组合式逻辑
│  ├─ src/services/api/         # tauriApi / adapters / ipcApiService / 类型与映射
│  ├─ src/services/api.ts       # 前端通信层统一导出
│  ├─ src/stores/               # 请求列表、事件批处理、统计、筛选、Scope、日志、插件
│  ├─ src/utils/                # 报文格式化、导出/截图、过滤配置、监听校验
│  ├─ src/router/ views/        # 单页入口与主视图
│  └─ src/types/                # 历史遗留类型定义（业务类型从 @/services/api 导入）
├─ cli/                        # 独立 dingdong-cli 客户端 crate
├─ backend/                     # Rust/Tauri 后端（Cargo.toml、tauri.conf.json、capabilities/、icons/）
│  ├─ src/commands/             # Tauri 命令（代理/请求/拦截/重放/证书/系统/文件/过滤/Scope/站点地图/日志/插件）
│  ├─ src/proxy/                # hudsucker MITM、CA authority、handler、上游 TLS
│  ├─ src/intercept/            # 队列、规则、DTO
│  ├─ src/replay/               # 重放执行与历史
│  ├─ src/filter/               # 候选 ID 高级搜索、Scope 与 Go 过滤编排
│  ├─ src/filter_script/        # Go 编译缓存、分批执行与脚本库
│  ├─ src/scope/                # 目标域模型、存储、匹配与 DNS 缓存
│  ├─ src/plugin/               # 插件清单/存储、Go 脚手架、长驻宿主、链执行、被动分析
│  ├─ src/logging/              # tracing 捕获 Layer、录制 worker、滚动文件 sink
│  ├─ src/db/                   # schema、单写线程、queries/、布局、日志写入
│  ├─ src/cert/                 # CA 加载/生成、证书信息、平台安装
│  ├─ src/dto/ utils/           # IPC 返回结构与内部工具
│  ├─ src/web_debug/            # CLI 接入控制面 + 浏览器调试桥（能力注册表/策略/审计）
│  ├─ src/events.rs state.rs error.rs lib.rs
│  ├─ capabilities/default.json
│  └─ tauri.conf.json
└─ mobile/                     # 移动端客户端子模块（Flutter，独立 git 仓库）
```

## 开发与质量门禁

```bash
make fmt           # cargo fmt
make type-check    # vue-tsc --noEmit
make lint          # cargo fmt --check + clippy -D warnings（backend + cli）+ eslint
make test          # cargo test（backend + cli）+ vitest
make check-size    # 单文件行数门禁
make verify        # type-check + lint + check-size + test
```

代码规模硬上限（源码文件）：全局 **500 行/文件**；Rust ≤400、TS/JS ≤350、Vue ≤400
（`<script setup>` ≤200、`<style>` ≤250）、CSS ≤400、SQL/配置 ≤300。源码超限必须拆分；
Markdown 超过 500 行仅触发 `make check-size` 警告，不阻断构建。
`scripts/file-length-baseline.json` 必须保持为空。

应用图标母版为 `src/backend/icons/source.png`（1024×1024 RGBA，青铜鎏金云钮与阳刻小篆「出入平安」
的栅格设计稿，不再维护 SVG 源），修改后在 `src/frontend` 重新生成平台图标：

```bash
cd src/frontend
TAURI_APP_PATH=../backend pnpm tauri icon ../backend/icons/source.png
```

图标方案成品与对比预览页存档在 `design/app-icon/`，直接打开 `design/app-icon/preview/index.html` 查看。

## 性能基准

两套基准用途不同：

```bash
make bench                     # 合成端到端吞吐基准（需 DISPLAY）
make bench-quick               # 合成基准冒烟
make bench-shop ARGS="--display :2"        # 电商靶站基准，按阈值判定
make bench-shop-quick ARGS="--display :2"  # 电商靶站冒烟
```

- 合成基准：HTTP/1.1 keep-alive、64 并发、1KB 响应、3 秒预热 + 15 秒测量，包含代理抓包、
  SQLite 落库与 Tauri 事件；结果写入 `.tmp/bench/bench-*/summary.json`，使用隔离数据目录和
  空闲端口，不会改动现有数据库。
- 电商靶站基准：以 `tools/perf-shop` 为目标，混合真实负载并对比 HTTP 与 HTTPS（完整 MITM
  TLS）两套 profile，按 `scripts/bench/shop/thresholds.json` 判定回归；报告存档见
  [doc/performance/](doc/performance/)。

两套基准都需要可用的 X11 显示；无头环境可用 Xephyr。

## 已知限制

- WebSocket：抓包、历史与数据帧拦截已实现；Ping/Pong/Close 控制帧不可拦截，超过 8 MiB
  的帧不进入拦截队列，超过 1 MiB 的帧入库只保留前 1 MiB（标记 truncated）；不支持
  permessage-deflate 协商（代理会剥离扩展头）。
- 重放：支持在原始/美化视图直接编辑报文文本、在十六进制视图按字节编辑并重发（包括二进制
  正文），编辑持久化到当前工程 `state/repeater.yaml`；没有新建、导入请求的界面，
  批量重放/session 未实现。
- 工程管理：`.ddproj` 新建/打开/保存/另存为、临时工程、目录与文件名模板、配置分层与
  崩溃恢复已实现；HAR 导入导出未实现。设置按 5 组 19 页组织，全部接入真实 IPC；
  代理页编辑真实监听配置（保存即重启监听），语言/字体写入 `config/ui.yaml`、快捷键写入
  `config/shortcuts.yaml`；拦截规则、代理自动化、Mock、目标域、流量日志页内可切用户级/项目级
  （项目覆盖用户，可清除回退）；设置包支持 YAML 导入导出。
- 右侧栏只提供插件入口；插件 passive findings 暂无前端列表页（后端与 API 已具备）。
- 高级过滤只覆盖当前已加载历史，不是全库分页查询；Go 脚本受信任且非沙箱。
- 代理启用 hudsucker `http2`，客户端与上游连接均可协商 HTTP/2；请求/响应默认全量缓冲后转发，
  命中流式规则的响应边收边转发；响应拦截只作用于全量缓冲响应，响应 Drop 返回合成 502。
- Windows/macOS 证书安装代码已实现但未在真机验证；当前只交付 Linux `.deb`。
- 顶部状态栏暂不显示内存/时间指标（内存采样未接入，后续按需加回）。
- `Cargo.toml` 的 `rust-version = "1.77"` 与实际依赖要求（≥1.86）不一致，构建前请使用
  Rust 1.86+（已在 1.97.1 验证）。

## 文档

- [AGENTS.md](AGENTS.md)：仓库权威说明、目录地图、硬约束、变更流程
- [doc/README.md](doc/README.md)：文档中心（按 AI / 开发者 / 使用者导航）
- [doc/ai/](doc/ai/README.md)：AI 编码代理参考（架构、IPC、数据、功能状态、专题）
- [doc/开发/](doc/开发/README.md)：人类开发者文档（快速开始、架构导读、前后端/插件开发、测试与基准）
- [doc/使用/](doc/使用/README.md)：人类使用者手册（安装、证书、抓包、拦截、重放、过滤、插件、日志、FAQ）
- [doc/performance/](doc/performance/)：代理性能基线报告存档
- [CHANGELOG.md](CHANGELOG.md)：版本历史
- [doc/legacy/](doc/legacy/)：迁移前历史资料（仅供参考，索引见 [doc/legacy/README.md](doc/legacy/README.md)）

> 根目录文档目录已由 `docs/` 更名为 `doc/`。`doc/legacy/`、性能报告存档与 CHANGELOG 旧条目
> 中出现的 `docs/` 路径是历史记录，保持原样；外部旧链接需要改为 `doc/`。

## 许可证与免责声明

本项目以 **GNU Affero General Public License v3.0（AGPL-3.0）** 开源发布，
完整协议文本见 [LICENSE](LICENSE)。Copyright (C) 2026 GitHubNull。

- 你可以自由使用、修改和分发本软件（包括商业用途），但衍生作品必须以同等协议开源；
  若以网络服务方式向用户提供修改后的版本，必须向这些用户提供对应的源代码。
- **本软件仅供合法的安全测试、教学与研究使用，请仅测试已获得明确授权的目标。**
  任何未经授权的测试行为及由此产生的一切后果由使用者自行承担。
- 根 CA 为内置固定证书，私钥随程序分发、所有安装共用；请仅在专用的授权测试设备/浏览器
  上信任，测试结束后移除信任配置。
- 使用前请阅读法律免责声明：[中文版](DISCLAIMER.md) ｜ [English](DISCLAIMER.en.md)（两份独立文档）。
- 子模块（`src/mobile` 移动端、`tools/perf-shop` 靶站）为独立仓库，适用各自仓库中的许可证。
