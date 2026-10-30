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
  ├─ commands/       代理、请求、拦截、重放、证书、文件/系统
  ├─ proxy/          hudsucker MITM、CA authority、捕获 handler
  ├─ intercept/      内存队列、规则匹配、队列视图
  ├─ replay/         reqwest 重放与历史
  ├─ cert/           根 CA 加载/生成、证书信息、平台安装
  ├─ db/             schema、单写线程、查询、旧库导入
  ├─ events.rs       Tauri 事件名常量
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

## 2. 代理与抓包

- `hudsucker 0.25`，支持同时监听多个地址/端口（默认 `0.0.0.0:8888`），客户端到代理
  支持 HTTP/2；上游强制 HTTP/1.1，请求/响应全量缓冲后转发。
- 监听配置持久化在 `app_data_dir()/config/proxy.json`
  （`{version, listeners:[{host,port}]}`），桌面端与开发浏览器调试桥共享；地址必须是
  IP 字面量，通配地址（`0.0.0.0` / `::`）独占端口，最多 16 条。
- 启停由 `ProxyManager` 的 lifecycle 锁串行化：全部端口先绑定成功再统一 spawn，任一失败
  整体释放；运行中保存配置会 stop→start 全部监听，新配置失败则恢复旧配置并保留原文件。
- `proxy/authority.rs`：从 `certs/ca.crt` + `ca.key` 构造 `Issuer`，为每个域名生成
  ECDSA 叶密钥与证书（DNS/IP SAN），TLS 1.2/1.3，ALPN `h2`/`http/1.1`；内存缓存。
- `proxy/handler.rs`：
  - 跳过 CONNECT、WebSocket upgrade、代理自身地址、Vite dev 地址；
  - 请求 body 收集 → 写 SQLite（等待 id/sequence）→ 发 `request:captured` → 转发；
  - 拦截命中时入队并等待 30s，可 forward/drop/modify；
  - 响应 body 收集 → 异步写库 → 发 `response:captured`（不含 body）；
  - 魔法域名 `http://dingdong/` 与 `http://127.0.0.1:<port>/cert` 返回 CA PEM。
- 请求/响应 DTO 跨 IPC 的 body 一律 Base64；列表与事件不携带 body。

## 3. 数据库

- SQLite（`rusqlite` bundled），WAL，单写线程 + 有界队列；读连接独立。
- schema 集中在 `db/schema.rs`：`projects`、`sessions`、`requests`、`responses`、
  `replay_records`、`replay_sessions` 及索引；启动时仅补齐缺失列。
- 列表 SQL 使用 `LEFT JOIN` 取最新响应，只查元数据，不读 body；详情才按 id 查 body。
- 首次启动若目标 DB 不存在，依次查找 `DINGDONG_LEGACY_DIR`、同级旧品牌目录
  `com.goditing.desktop`、当前目录/可执行文件祖先中的 `data/goditing.db`，找到后用
  `rusqlite::backup` 只读复制旧库，并迁移 `certs/`；源库只读。
- 旧 Go 时间戳（含 `m=+` 单调时钟）导入时归一化为 RFC3339；
  `data_sequence`/`date_time` 回填，序列号从 `MAX(sequence_number)` 继续。

## 4. 拦截

- `intercept/queue.rs` 维护内存队列；每条请求有 oneshot 通道等待动作。
- 规则：method / host / content-type / URL glob，多条规则按 OR 匹配；空规则拦截全部。
- 动作：`forward`、`drop`、`modify`（请求与/或响应）；30s 未处理自动放行原始请求。
- 事件：`intercept:statusChanged`、`intercept:queueUpdated`（队列快照）。

## 5. 重放

- `replay/mod.rs` 使用 `reqwest`（rustls）直连目标，不经过本机代理。
- 返回 `{success, record, response:{statusCode,status,headers,body}, responseTime}`，
  响应 body 为解压后的 Base64；记录写入 `replay_records`。
- 前端重放器可从代理列表接收请求（发送时自动补全详情正文），历史来自本地与后端合并。

## 6. IPC 契约

命令（Tauri `invoke`，Rust 侧 snake_case）：

| 领域 | 命令 |
|---|---|
| 代理 | `start_proxy`、`stop_proxy`、`get_proxy_status`、`restart_proxy`、`get_proxy_config`、`save_proxy_listeners` |
| 请求 | `get_requests`、`get_request`、`delete_request`、`delete_requests`、`clear_requests`、`get_request_count`、`update_request_metadata`、`get_statistics` |
| 拦截 | `enable_intercept`、`disable_intercept`、`get_intercept_status`、`forward_intercepted_request`、`drop_intercepted_request`、`modify_intercepted_request`、`get_intercept_queue`、`get_intercept_rules`、`set_intercept_rules` |
| 重放 | `replay_request`、`get_replay_history` |
| 文件 | `open_file_dialog`、`save_file_dialog`（可选 `filters`）、`write_binary_file`（Base64 二进制写盘，≤64MB） |
| 证书 | `get_ca_certificate_info`、`install_ca_certificate` |
| 系统 | `get_system_info`、`get_app_version`、`open_url` |

事件：

| 事件 | payload |
|---|---|
| `request:captured` | 平铺 RequestDto（无 body） |
| `response:captured` | 平铺 ResponseDto（无 body） |
| `proxy:statusChanged` | `{running, port, listeners:[{host,port,running}]}`（`port` 为首个监听端口，停止为 0） |
| `intercept:statusChanged` | `{enabled}` |
| `intercept:queueUpdated` | `InterceptView[]` |

前端订阅在 adapter 统一注册；`request:captured` 事件按 50ms 批量合并入列表，响应事件
若早于批次到达会暂存并在入表时合并。

二进制导出链路：前端生成 xlsx（`utils/tableExport.ts`）或表格 PNG（`utils/tableScreenshot.ts`），
经 `save_file_dialog`（带 filters）选择路径后调用 `write_binary_file`；表格截图复制到系统剪贴板
使用 `tauri-plugin-clipboard-manager`（能力 `clipboard-manager:allow-write-image`，tauri 启用
`image-png` 解码）；浏览器调试桥改用 Blob 下载与 `navigator.clipboard`。

### 6.1 开发浏览器调试桥

- 启动：`DINGDONG_WEB_DEBUG=1 make dev`；`web_debug` 模块受
  `#[cfg(debug_assertions)]` 保护，release 不包含路由、监听器或 token 生成逻辑。
- `POST http://127.0.0.1:1421/invoke` 接收 `{name,args}`，仅白名单调用上表中当前
  `ipcApiService` 使用的 26 个命令，直接复用 command 函数和 DTO；未知命令拒绝。
- `GET /events` 升级为 WebSocket。debug 模块用 `AppHandle::listen` 订阅五类现有事件，
  经有界 broadcast 扇出到每个浏览器连接，原 Tauri `emit` 与桌面窗口不受影响。
- 每次启动生成 256 位随机 token，写入 gitignore 的
  `src-tauri/target/dingdong-web-debug.json`；Vite `configureServer` 同源读取并提供
  `/__dingdong_debug__/config`，生产 `dist` 不含此入口。HTTP 用 Bearer，WS 首帧鉴权，
  token 不进入 URL 或持久存储。
- 仅监听 loopback，严格校验 Host 与 Vite Origin，CORS 不用通配符或 cookie。WS 鉴权成功
  后发送 ready 与代理/拦截快照；断线重连后请求 store 重新加载历史，修改类命令不自动重试。

## 7. 性能设计

- 上游连接由 hudsucker/hyper 连接池复用，不再每请求新建 client。
- 列表与事件不传 body；详情按需查询、解压、Base64 解码。
- SQLite 单写线程；请求插入完成即转发，响应插入异步。
- 前端列表只保留元数据，分页渲染；移除整表 localStorage 写入。
- 超过 2.4MB 的响应图片已验证可渲染；连续 300+ 请求下列表可正常滚动与查看详情。

## 8. 证书

- 根 CA：优先复用 `app_data_dir()/certs/ca.crt` 与 `ca.key`；不存在则生成 RSA-2048。
- 信息：subject、SHA-256 指纹、到期时间。
- 安装：Linux 导入系统 CA 与 NSS 用户库（`certutil` 缺失时经 pkexec 安装
  `libnss3-tools`）；macOS 使用 security 命令；Windows 使用 certutil。
  Windows/macOS 路径未在真机验证。

## 9. 已知缺口

- WebSocket 抓包未实现（前端仅保留历史面板）。
- 项目管理 CRUD、HAR/项目文件导入导出、批量重放/session 未暴露。
- 上游 HTTP/2 不支持；请求/响应全量缓冲，无流式转发。
- 顶部状态栏未展示内存/时间指标（内存采样未接入，后续按需加回）。

## 10. 历史资料

迁移前的实现与设计文档已归档到 [docs/legacy/](legacy/)，仅用于历史参考，不代表当前实现。
