# 叮咚（Dingdong）架构总览

叮咚是 Tauri v2 单进程桌面应用：Rust 后端负责 MITM 代理、SQLite、拦截、重放与证书管理；
Vue 3 前端在桌面窗口通过 Tauri IPC (`invoke` / `listen`) 调用命令并接收事件。开发浏览器
可通过显式启用的本机 HTTP/WebSocket 调试桥复用同一命令与事件契约。

## 1. 总体结构

```
Vue 3 (Vite)
  │  invoke / listen（@tauri-apps/api）
  ▼
Tauri v2 Rust（frontend/src-tauri）
  ├─ commands/       代理、请求、拦截、重放、证书、文件/系统、过滤、Scope
  ├─ proxy/          hudsucker MITM、CA authority、上游 TLS、捕获 handler
  ├─ intercept/      内存队列、规则匹配、队列视图
  ├─ replay/         reqwest 重放与历史
  ├─ filter/         按候选 ID 的高级搜索、Scope 与脚本过滤编排
  ├─ filter_script/  Go 编译缓存、分批 JSON Lines runner、脚本库
  ├─ scope/          目标域模型、原子存储、匹配与有界 DNS 缓存
  ├─ plugin/         插件系统：清单/存储、Go 脚手架、长驻宿主、链执行、被动分析
  ├─ cert/           根 CA 加载/生成、证书信息、平台安装
  ├─ db/             schema、单写线程、queries/、时间归一化、旧库导入
  ├─ dto/            IPC 返回结构
  ├─ utils/          后端内部工具
  ├─ events.rs       Tauri 事件名常量
  ├─ state.rs        共享 AppState
  ├─ error.rs        错误类型
  └─ web_debug/      仅 debug_assertions：本机 HTTP/WS 调试桥
```

前端分层：

```
components ──▶ stores ──▶ services/api/ipcApiService ──▶ adapterFactory
components ──▶ composables ──▶ services / stores                │
                                      ┌─────────────────────────┴────────────────────┐
                                      ▼                                              ▼
                              tauriAdapter ──▶ tauriApi              webDebugAdapter ──▶ HTTP / WS
                                      │                                              │
                                      └────────────── 同一 Rust AppState ────────────┘
```

`frontend/src/services/api.ts` 是通信层统一导出（barrel）；组件可经 `ipcApiService` 调用，
但不得直接 `invoke`。

## 2. 代理与抓包

- `hudsucker 0.25`，支持同时监听多个地址/端口（默认 `0.0.0.0:8888`），客户端到代理
  支持 HTTP/2；上游只启用 HTTP/1.1，请求/响应全量缓冲后转发。
- 监听配置持久化在 `app_data_dir()/config/proxy.json`
  （`{version, listeners:[{host,port}]}`），桌面端与开发浏览器调试桥共享；地址必须是
  IP 字面量，通配地址（`0.0.0.0` / `::`）独占端口，最多 16 条。
- 启停由 `ProxyManager` 的 lifecycle 锁串行化：全部端口先绑定成功再统一 spawn，任一失败
  整体释放；运行中保存配置会 stop→start 全部监听，新配置失败则恢复旧配置并保留原文件。
- `proxy/authority.rs`：从 `certs/ca.crt` + `ca.key` 构造 `Issuer`，为每个域名生成
  ECDSA 叶密钥与证书（DNS/IP SAN），TLS 1.2/1.3，ALPN `h2`/`http/1.1`；内存缓存。
  根 CA 优先复用已有文件；文件不存在时生成新的 ECDSA P-256 根 CA（旧版本遗留的 RSA 根 CA
  仍可直接复用）。
- `proxy/upstream.rs`：上游 TLS 使用独立根集合；`DINGDONG_UPSTREAM_CA` 只为其追加信任的
  CA，不影响 replay 的 `reqwest` 客户端。
- `proxy/handler.rs`：
  - 跳过 CONNECT、WebSocket upgrade、代理自身地址、Vite dev 地址；
  - 请求 body 收集 → 写 SQLite（等待 id/sequence）→ 发 `request:captured` → 转发；
  - 拦截命中时入队并等待 30s，可 forward/drop/modify；
  - 响应 body 收集 → 异步写库 → 发 `response:captured`（不含 body）；
  - 魔法域名 `http://dingdong/` 与 `http://127.0.0.1:<port>/cert` 返回 CA PEM。
- 请求/响应 DTO 跨 IPC 的 body 一律 Base64；抓包事件与列表查询不携带 body，
  但拦截队列快照是例外（见 §4）。

## 3. 数据库

- SQLite（`rusqlite` bundled），WAL，单写线程 + 有界队列；读连接独立。
- schema 集中在 `db/schema.rs`：`projects`、`sessions`、`requests`、`responses`、
  `replay_records`、`replay_sessions`、`app_logs` 及索引（`app_logs` 存 `ts_ms` epoch
  毫秒，不进入时间戳归一化清单）。
- 启动维护顺序固定为：
  1. `CREATE TABLE/INDEX IF NOT EXISTS`；
  2. `ensure_columns`：只对 `requests` 用 `PRAGMA table_info` 补齐缺失列；
  3. Body 参数标记回填：每批 200 条在事务内处理 `has_body_params IS NULL` 的旧数据，
     识别失败保留 unknown，不误写为 false；
  4. 通用回填：`data_sequence`、`date_time`、`status_code`、`response_length`；
  5. `INSERT OR IGNORE` 默认项目 `projects(id=1)`；
  6. 时间戳归一化：每次启动遍历 6 张表、22 个时间列，统一为 RFC3339。
- 列表 SQL 使用 `LEFT JOIN` 取最新响应并派生 `has_response`，只查元数据，不读 body；
  请求另持久化 nullable `has_body_params` 与 `listen_port`，旧监听端口保持 NULL。
  只有详情、正文搜索或 Go 脚本过滤才按 id 批量读取 body。
- 首次启动若目标 DB 不存在，依次查找 `DINGDONG_LEGACY_DIR`、同级旧品牌目录
  `com.goditing.desktop`、当前目录/可执行文件祖先中的 `data/goditing.db`，找到后用
  `rusqlite::backup` 只读复制旧库，并只迁移 `certs/ca.crt` 与 `certs/ca.key`；其余配置
  不复制。源库只读。导入后同样执行上述启动维护。
- 旧 Go 时间戳（含 `m=+` 单调时钟）归一化为 RFC3339；
  `data_sequence`/`date_time` 回填，序列号从 `MAX(sequence_number)` 继续。

## 4. 拦截

- `intercept/queue.rs` 维护内存队列；每条请求有 oneshot 通道等待动作。
- 规则：method / host / content-type / URL glob，多条规则按 OR 匹配；空规则拦截全部。
- 动作：`forward`、`drop`、`modify`（请求与/或响应）；30s 未处理自动放行原始请求。
- 事件：`intercept:statusChanged`、`intercept:queueUpdated`（队列快照）。
- `intercept:queueUpdated` 的 `InterceptView` 携带 `body` / `requestBody`，用于前端编辑
  拦截内容；这是唯一跨事件传输 body 的场景。

## 5. 重放

- `replay/mod.rs` 使用 `reqwest`（rustls）直连目标，不经过本机代理，超时 30s，
  不自动解压，响应 body 解压后以 Base64 返回。
- 返回 `{success, record, response:{statusCode,status,headers,body}, responseTime}`，
  记录写入 `replay_records`。
- 前端可在报文十六进制视图中双击字节修改请求/响应，编辑结果同步回各显示模式与「发送到重放」。
  二进制正文以 Base64 保存在 `requestBodyBase64` / `responseBodyBase64`，重放时通过
  `body_base64` 传给后端并按原始字节发送。没有新建、导入请求的界面。

### 5.1 高级过滤、Target Scope 与 Go 脚本

- 高级过滤只覆盖当前已加载历史。`advancedMode` 由 Apply 时当前页签决定：`settings` 执行弹窗内
  元数据、Scope 和高级搜索，`script` 只执行 Go，二者互斥；弹窗外快速搜索、方法、Host、状态码分组
  始终保留并 AND。非当前模式草稿保留但不校验、不计 chips、不进入远程签名或 IPC。
- 设置模式先同步执行元数据条件，再把候选 IDs 与远程配置传给 `filter_requests`；后端只返回匹配/
  失败 IDs、警告、统计和 Scope revision，不把 body 引入列表 IPC。Go 全停是合法状态，不调用
  `filter_requests`，公共快速条件候选直接通过。
- 高级搜索字段内 OR、与其他条件 AND，Negative 对字段 OR 结果取反；只有正文搜索或 Go 启用时
  才批量读取 body。前端按候选 ID、远程配置和 item revision 缓存结果，操作 ID 防止乱序回写；
  新抓包/响应/备注/颜色变化标 dirty，失败或未评估 IDs 始终不冒充匹配，可显式 Retry。
- Scope 保存在 `config/scope.json`，由独立「目标 → 目标域」页面显式保存，草稿载入文件不会
  直接覆盖已保存配置。Exclude 优先；存在启用 Include 时必须命中至少一条，无启用 Include 时全部
  out-of-scope。规则的 Prefix 是基础范围且始终生效（简单模式只看前缀；高级模式的前缀可留空），
  高级字段为空表示该维度任意，非空时只在前缀范围内进一步收窄。高级 IP 规则仅在需要时解析目标
  DNS，使用有界 TTL 正/负缓存和超时；不以客户端 `ip_address` 代替目标 IP。Scope 只影响历史
  过滤和脚本 `InScope`，不影响抓包、拦截或重放。
- Go 脚本实现 `func matches(item *HistoryItem) bool`。Rust 按源码、协议、Go 版本和平台哈希缓存
  可执行文件，每批最多 100 条通过一个进程执行 JSON Lines；请求/响应 Body 以 Go `[]byte` 接收，
  无响应时 ResponseBody 为 nil。进程不经过 shell，支持取消。
- Go 执行硬限制：源码 ≤128 KiB、编译超时 60s、运行超时 15s、每批 100 条 / 32 MiB body、
  单流输出 ≤1 MiB、脚本库 ≤256 条 / 32 MiB、编译与运行并发均为 1、`GOPROXY=off`、
  `GOTOOLCHAIN=local`、目标 `go 1.20`。越界即失败并返回可操作诊断。
- Go 是**受信任本地代码，不是沙箱**，拥有当前用户权限。脚本库保存在
  `config/request-filter-scripts.json`，编译缓存位于 `config/filter-script-cache/`；外部依赖和
  自动工具链下载被禁用，编译/运行失败采用 fail-closed 并返回可操作诊断。
- 前端直接集成 CodeMirror 6，提供 Go 高亮、24 个 `HistoryItem` 字段补全和 `matches` snippet。
  库内最多一条 `enabled`，`set_filter_script_enabled` 在同一锁内切换并原子保存；普通载入不自动启用，
  库启停只选择草稿，底部 Apply 才改变过滤。新建、外部或未保存源码作为瞬态脚本 Apply 时清空库选择，
  避免重启恢复另一份源码。

### 5.2 插件系统（Go 子进程插件）

- 插件 = `plugin.json` + Go 源码（+ 可选 `ui/` 页面），导入即复制到 `config/plugins/<id>/`，
  清单持久化在 `config/plugins.json`（多插件可同时启用，插件名全局唯一）。
- 执行序 = (priority 升序, name 字母序)；级别 1–999999，0/1000000 为软件自身的链端哨兵；
  每次钩子调用携带 `chain{self,prev,next}`（名字/版本/级别）支持管道式协作。
- 钩子：`preSend`/`postReceive`（代理 handler 拦截块之后，fail-open；`scopes` 区分
  proxy/replay）、`decode`/`encode`（详情与拦截视图的密文→明文→密文回路，encode 失败中止
  重放/放行）、`annotate`（写库后异步打 color/note，发 `request:updated`）、`lifecycle`
  （onLoad/onUnload）、`passive`（`--passive` 分批模式，复用 filter_script 的分批与子进程底座）。
- 实时钩子走长驻子进程 JSON Lines（握手 → invoke/result 配对 → log 帧）；stderr 持续排空；
  单钩子默认 200ms 超时、链预算 1s；连续失败 5 次熔断、30s 冷却；崩溃退避重启至 30s 封顶。
- 编译复用泛化后的 `filter_script/build.rs::ensure_binary`（缓存键 = 渲染源码 + 协议版本
  `dingdong-go-plugin-v1` + Go 版本 + OS/ARCH），filter 脚本行为不变（旧缓存仅重编一次）。
- 插件 UI：`configSchema` 自动生成「配置」表单；`ui.entry` 页面渲染在 sandboxed iframe，
  经 token 握手的 postMessage 桥调用 `dingdong.getConfig/setConfig/call/log`。
- 插件是受信任本地代码、非沙箱；插件 UI iframe 无 allow-same-origin。
- 开发文档见 [PLUGIN_DEVELOPMENT.md](PLUGIN_DEVELOPMENT.md)。

### 5.3 应用日志系统

- 捕获：`logging/layer.rs` 的 tracing Layer（`registry()` 组合 fmt stderr + EnvFilter +
  自定义 Layer）把事件经 `OnceLock` 全局有界 channel（16k）发给 worker；target 以
  `dingdong_lib::logging` 开头的事件跳过（防递归），队列满丢弃并计数。
- 录制：`logging/worker.rs` 的 `LogService`（挂在 `AppState.logging`）按录制开关门控，
  攒批 512 条或 250ms 后经 `Db::submit_logs`（fire-and-forget，不占写队列槽位回复）走单写
  线程批量事务写 `app_logs`；每 64 批按 `db_limit`（默认 64 万）删除最旧记录。录制状态
  （开关/开始时间/时长）持久化在 `config/log-recording.json`，重启恢复；`tokio::select!`
  的 deadline 分支到时自动停止。可同时写滚动文件（`logs/` 或配置目录，按天/按小时/
  不滚动，文件名前缀与日期格式可配）。
- 查询：`get_logs` 按索引裁剪（`after_id`/级别/时间范围）后 Rust 侧 regex 过滤
  （大小写敏感可选、普通模式自动转义，扫描上限 10 万候选），返回结构化
  `{id, tsMs, time, level, target, message}`（`time` 按用户格式串预渲染，默认
  `2026-11-02 08:30:00.12345` 本地时区，`%.5f` 为自实现展开）。
- 前端「日志」页（与代理/重放/目标同级）500ms 轮询增量拉取，支持搜索（大小写敏感/
  正则开关）、级别多选过滤、时间范围弹层、token 级语法高亮、行号开关（默认开）、
  自动滚底、导出 .log/.csv（分页拉取，上限 5 万行）；配置在「设置 → 日志设置」
  （`config/log-settings.json`）。无新增事件。

## 6. IPC 契约

命令（Tauri `invoke`，Rust 侧 snake_case），共 **66 个**：

| 领域 | 命令 |
|---|---|
| 代理 | `start_proxy`、`stop_proxy`、`get_proxy_status`、`restart_proxy`、`get_proxy_config`、`save_proxy_listeners` |
| 日志 | `get_log_settings`、`save_log_settings`、`set_log_recording`、`get_log_recording_status`、`get_logs`、`clear_logs` |
| 请求 | `get_requests`、`get_request`、`delete_request`、`delete_requests`、`clear_requests`、`get_request_count`、`update_request_metadata`、`get_statistics` |
| 站点地图 | `list_site_map`（按 host/path 聚合，不读 body）、`list_site_map_requests`（host + 可选 path 前缀，≤5000 条） |
| 拦截 | `enable_intercept`、`disable_intercept`、`get_intercept_status`、`forward_intercepted_request`、`drop_intercepted_request`、`modify_intercepted_request`、`get_intercept_queue`、`get_intercept_rules`、`set_intercept_rules` |
| 重放 | `replay_request`、`get_replay_history` |
| 过滤 | `filter_requests`、`cancel_request_filter` |
| 目标域 | `get_scope`、`save_scope`、`load_scope_file` |
| 脚本库 | `get_filter_script_library`、`upsert_filter_script`、`set_filter_script_enabled`、`delete_filter_script`、`load_filter_script_file` |
| 插件 | `list_plugins`、`add_plugin`、`remove_plugin`、`set_plugin_enabled`、`set_plugin_priority`、`reload_plugin`、`get_plugin_output`、`clear_plugin_output`、`get_plugin_source`、`get_plugin_config`、`set_plugin_config`、`call_plugin_action`、`get_plugin_ui`、`run_plugin_passive` |
| 文件 | `open_file_dialog`、`save_file_dialog`（均可选 `filters`）、`write_binary_file`（Base64 二进制写盘，≤64MB） |
| 证书 | `get_ca_certificate_info`、`install_ca_certificate` |
| 系统 | `get_system_info`、`get_app_version`、`open_url`、`read_clipboard_text` |

事件（共 **9 个**）：

| 事件 | payload |
|---|---|
| `request:captured` | 平铺 RequestDto（无 body） |
| `response:captured` | 平铺 ResponseDto（无 body） |
| `proxy:statusChanged` | `{running, port, listeners:[{host,port,running}]}`（`port` 为首个监听端口，停止为 0） |
| `intercept:statusChanged` | `{enabled}` |
| `intercept:queueUpdated` | `InterceptView[]`（携带 body / requestBody，及插件解码字段） |
| `request:updated` | `{id, note, color}`（插件 annotate 打标后行刷新） |
| `plugin:statusChanged` | `{id, status, error?}` |
| `plugin:output` | `{id, entry:{seq,ts,stream,level,message}}` |
| `plugin:finding` | `{pluginId, requestId, severity, title, detail}` |

前端订阅在 adapter 统一注册；`request:captured` 事件按 50ms 批量合并入列表，响应事件
若早于批次到达会暂存并在入表时合并。初始加载 1000 条，内存上限 2000 条，表格分页
50/100/200/500。

二进制导出链路：前端生成 xlsx（`utils/tableExport.ts`）、表格 PNG（`utils/tableScreenshot.ts`）
或报文可视区 PNG（`utils/messageScreenshot.ts`），经 `save_file_dialog`（带 filters）选择路径后
调用 `write_binary_file`；截图复制到系统剪贴板使用 `tauri-plugin-clipboard-manager`
（能力 `clipboard-manager:allow-write-image`，tauri 启用 `image-png` 解码）；浏览器调试桥改用
Blob 下载与 `navigator.clipboard`。

### 6.1 开发浏览器调试桥

- 启动：`DINGDONG_WEB_DEBUG=1 make dev`；`web_debug` 模块受
  `#[cfg(debug_assertions)]` 保护，release 不包含路由、监听器或 token 生成逻辑。
- `POST http://127.0.0.1:1421/invoke` 接收 `{name,args}`，仅白名单调用 **57 个**命令，
  直接复用 command 函数和 DTO；未知命令拒绝。未进入白名单的 9 个命令是
  `get_app_version`、`save_file_dialog`、`write_binary_file`、`delete_request`、
  `get_request_count`、`set_intercept_rules` 及日志写类命令 `save_log_settings`、
  `set_log_recording`、`clear_logs`（日志桥接只读）。
- `GET /events` 升级为 WebSocket。debug 模块用 `AppHandle::listen` 订阅全部 9 类事件，
  经有界 broadcast 扇出到每个浏览器连接，原 Tauri `emit` 与桌面窗口不受影响。
- 每次启动生成 256 位随机 token，写入 gitignore 的
  `src-tauri/target/dingdong-web-debug.json`；Vite `configureServer` 同源读取并提供
  `/__dingdong_debug__/config`，生产 `dist` 不含此入口。HTTP 用 Bearer，WS 首帧鉴权，
  token 不进入 URL 或持久存储。
- 仅监听 loopback，严格校验 Host 与 Vite Origin，CORS 不用通配符或 cookie。WS 鉴权成功
  后发送 ready 与代理/拦截快照；断线重连后请求 store 重新加载历史，修改类命令不自动重试。

## 7. 性能设计

- 上游连接由 hudsucker/hyper 连接池复用，不再每请求新建 client。
- 列表与抓包事件不传 body；详情按需查询、解压、Base64 解码。
- SQLite 单写线程；请求插入完成即转发，响应插入异步。
- 前端请求事件 50ms 批量合并；列表只保留元数据并分页渲染，初始加载 1000 条、内存上限
  2000 条，页脚分页 50/100/200/500；移除整表 localStorage 写入。
- 报文与表格导出按当前页/当前选中内容生成，不一次性读取全库 body。

## 8. 证书

- 根 CA：优先复用 `app_data_dir()/certs/ca.crt` 与 `ca.key`；不存在则生成 ECDSA P-256
  根 CA。旧版本遗留的 RSA 根 CA 继续复用，叶证书始终为 ECDSA。
- 信息：subject、SHA-256 指纹、到期时间。
- 安装：Linux 导入系统 CA 与 NSS 用户库（`certutil` 缺失时经 pkexec 安装
  `libnss3-tools`）；macOS 使用 security 命令；Windows 使用 certutil。
  Windows/macOS 路径未在真机验证。
- 设置页只有证书管理接通真实 IPC（信息、`http://dingdong/` 下载页、安装）；代理设置只写
  localStorage，其余设置页为占位。

## 9. 已知缺口

- WebSocket 抓包未实现（前端面板为 mock）。
- 重放支持 Hex 字节编辑与二进制正文，但没有新建/导入请求；批量重放/session 未实现。
- 项目管理 CRUD、HAR/`.pproj` 导入导出未实现；项目页面为 prompt/alert/localStorage mock。
- 拦截规则保存命令目前只写内存，前端未持久化。
- 帮助菜单链接占位。
- 上游只支持 HTTP/1.1；请求/响应全量缓冲，无流式转发。
- 高级过滤只覆盖当前已加载历史；Go 脚本受信任且非沙箱。
- Windows/macOS 证书安装未真机验证；仅交付 Linux `.deb`。
- 顶部状态栏未展示内存/时间指标（内存采样未接入，后续按需加回）。
- `Cargo.toml` 的 `rust-version = "1.77"` 与依赖实际要求（≥1.86）不一致，当前按
  Rust 1.97.1 验证。

## 10. 历史资料

迁移前的实现与设计文档已归档到 [doc/legacy/](legacy/)，仅用于历史参考，不代表当前实现。
历史归档、性能报告存档与 CHANGELOG 旧条目中的 `docs/` 是更名前的旧目录名，保持原样。
