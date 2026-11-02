# AGENTS.md

本文件是本仓库面向所有 AI 编码代理（Claude Code、Qoder、Codex、Cursor 等）的唯一权威说明。
事实优先级：**代码 > 本文件 > README.md > doc/**。发现本文件与代码不一致时，以代码为准，并顺手修正本文件。

## 1. 项目定位

**叮咚 (Dingdong)** 是一款跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具。

- 用户：安全研究人员、渗透测试工程师、Web 开发者
- 形态：Tauri v2 单进程桌面应用，Rust 后端 + Vue 3 前端 + 系统 WebView
- 定位：覆盖代理与重放的核心工作流，保持轻量、开箱即用
- 边界：仅面向**已获授权**的测试目标

## 2. 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2（声明 2.11.5，锁定 2.12.5） |
| 后端 | Rust 1.97.1 已验证，依赖实际要求 ≥1.86；MITM 代理 `hudsucker 0.25` |
| 前端 | Vue 3（下界 3.3.4，锁定 3.5.44）、TypeScript ~5.1.6、Vite 4.5.14 |
| UI | Tailwind CSS 3.4.17（原子化，不依赖组件库） |
| 状态 | 业务 store 为普通 `reactive` / `ref` 模块；Pinia 2.3.1 仅遗留代码使用 |
| 图标 | `@remixicon/vue`（业务组件按需直接导入） |
| 存储 | SQLite，`rusqlite` bundled + WAL，单写线程 |
| TLS | `rustls` + `rcgen`（复用已有根 CA；新生成 CA 为 ECDSA P-256，按域名签发 ECDSA 叶证书） |
| 重放 | `reqwest`（rustls，不自动解压，30s 超时） |

`frontend/src-tauri/Cargo.toml` 的 `rust-version = "1.77"` 是历史字段，与 `hudsucker 0.25`
要求的 ≥1.86 不一致；不要据此降低构建工具链，改动该字段需单独立项。

## 3. 仓库地图

| 路径 | 职责 |
|---|---|
| `frontend/src/` | Vue 业务实现 |
| `frontend/src/components/` | 布局、请求列表、详情、拦截、重放、设置、目标域与 `ui/` 基础控件 |
| `frontend/src/composables/` | 过滤、选择、长按、远程过滤、报文查看、Toast 等组合式逻辑 |
| `frontend/src/stores/` | 请求列表、事件批处理、统计与筛选状态 |
| `frontend/src/services/api/` | 通信层：Tauri/开发 Web adapter、`ipcApiService`、类型与映射 |
| `frontend/src/services/api.ts` | 通信层统一导出（barrel） |
| `frontend/src/utils/` | 报文格式化、表格/报文截图、导出、过滤配置、旧键迁移 |
| `frontend/src/router/`、`views/` | 单页入口与主视图 |
| `frontend/src/types/` | 历史遗留类型定义，业务代码不再新增引用 |
| `frontend/src-tauri/` | Rust 后端、Tauri 配置、capabilities、图标 |
| `frontend/src-tauri/src/commands/` | Tauri 命令（代理/请求/拦截/重放/证书/系统/文件/过滤/Scope） |
| `frontend/src-tauri/src/proxy/` | hudsucker MITM、CA authority、捕获 handler、跳过规则 |
| `frontend/src-tauri/src/intercept/` | 内存队列、规则匹配、拦截 DTO |
| `frontend/src-tauri/src/replay/` | 重放执行与历史 |
| `frontend/src-tauri/src/filter/` | 候选 ID 高级搜索、Scope 与 Go 过滤编排 |
| `frontend/src-tauri/src/filter_script/` | Go 编译缓存、分批执行与脚本库 |
| `frontend/src-tauri/src/scope/` | 目标域模型、存储、匹配与 DNS 缓存 |
| `frontend/src-tauri/src/plugin/` | 插件系统：清单/存储、Go 脚手架、长驻宿主、链执行、被动分析 |
| `frontend/src-tauri/src/logging/` | 应用日志：tracing 捕获 Layer、录制 worker、滚动文件 sink、`log-settings.json` |
| `frontend/src-tauri/src/db/` | schema、单写线程、`queries/`、时间归一化、旧库导入 |
| `frontend/src-tauri/src/cert/` | CA 加载/生成、信息、Linux/macOS/Windows 安装 |
| `frontend/src-tauri/src/dto/`、`utils/` | IPC 返回结构与内部工具 |
| `frontend/src-tauri/src/web_debug/` | 仅 debug 构建的本机浏览器调试桥 |
| `frontend/src-tauri/src/events.rs`、`state.rs`、`error.rs` | 事件常量、共享状态、错误类型 |
| `scripts/check-file-length.mjs` | 单文件行数门禁 |
| `doc/legacy/` | 迁移前历史资料，仅供行为参考 |

前端分层（单向依赖）：

```
components ──▶ stores ──▶ services/api/ipcApiService ──▶ adapterFactory
components ──▶ composables ──▶ services / stores                │
                                      ├─ tauriAdapter ──▶ tauriApi ──▶ invoke/listen
                                      └─ webDebugAdapter ──▶ HTTP/WS（仅开发浏览器）
```

组件可直接经 `ipcApiService` 调用后端，**禁止直接 `invoke`**；跨组件状态只经 store。

## 4. 命令

统一入口是 Makefile：

```bash
make install       # pnpm install + cargo fetch
make dev           # pnpm tauri dev（窗口 + Vite 热更新）
make dev-frontend  # 仅前端 Vite dev server（无后端）
# DINGDONG_WEB_DEBUG=1 make dev：额外启用本机浏览器完整调试桥（127.0.0.1:1421）
make build         # pnpm tauri build --bundles deb
make test          # cargo test + vitest（无测试文件时通过）
make lint          # cargo fmt --check + clippy -D warnings + eslint
make fmt           # cargo fmt（写回格式）
make type-check    # vue-tsc --noEmit
make check-size    # 单文件行数门禁
make verify        # type-check + lint + check-size + test
make bench         # 合成代理吞吐基准（3 runs，需 DISPLAY）
make bench-quick   # 合成基准冒烟（需 DISPLAY）
make bench-shop    # 电商靶站基准，按阈值判定（需 DISPLAY）
make bench-shop-quick  # 电商靶站冒烟（需 DISPLAY）
make clean         # 清理 target 与 dist
```

底层等价命令：

```bash
cd frontend && pnpm tauri dev
cd frontend && pnpm tauri build --bundles deb
cd frontend && pnpm run type-check
cd frontend && pnpm run lint
cd frontend/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd frontend/src-tauri && cargo test
```

运行时数据（均已 gitignore）：

| 内容 | 位置 |
|---|---|
| SQLite | Tauri `app_data_dir()/data/dingdong.db`（Linux 默认 `~/.local/share/com.dingdong.desktop/data/`） |
| 根 CA | `app_data_dir()/certs/ca.crt`、`ca.key` |
| 监听配置 | `app_data_dir()/config/proxy.json`（多条 `{host,port}`，桌面端与浏览器调试桥共享） |
| 目标域 | `app_data_dir()/config/scope.json`（只影响历史过滤与脚本 `InScope`） |
| 脚本库 | `app_data_dir()/config/request-filter-scripts.json` |
| 脚本编译缓存 | `app_data_dir()/config/filter-script-cache/` |
| 插件 | `app_data_dir()/config/plugins.json` 与 `config/plugins/<id>/`（含 config.json） |
| 插件编译缓存 | `app_data_dir()/config/plugin-cache/` |
| 日志配置 | `app_data_dir()/config/log-settings.json`（文件 sink/滚动/时间格式/DB 上限）与 `config/log-recording.json`（录制开关与时长，重启恢复） |
| 应用日志 | stderr（开发时在终端查看）+ SQLite `app_logs` 表（录制开启时异步批量写入）；启用文件 sink 后滚动写入 `logs/` |

环境变量：`DINGDONG_DATA_DIR` 覆盖数据目录；`DINGDONG_LEGACY_DIR` 指定旧库导入来源；
`DINGDONG_AUTOSTART_PROXY=1` 用于无 UI 验收，配 `DINGDONG_PROXY_PORT=8899` 时临时只监听
`0.0.0.0:8899`（不写配置文件），否则按 `config/proxy.json` 启动；
`DINGDONG_AUTOSTART_INTERCEPT=1` 自动开启拦截。默认监听 `0.0.0.0:8888`，可配置多条监听地址。
`DINGDONG_WEB_DEBUG=1` 仅在 debug 构建启用浏览器调试桥；`DINGDONG_WEB_DEBUG_PORT`
覆盖默认 **1421**，服务只绑定 loopback，release 设置这些变量无效。
`DINGDONG_UPSTREAM_CA` 为代理上游 TLS 追加信任的 CA 文件，不影响 replay 的独立 `reqwest`
客户端；`RUST_LOG` 控制后端日志级别。

启动时若新库不存在，会依次查找 `DINGDONG_LEGACY_DIR`、同级旧品牌目录
`com.goditing.desktop`、当前目录/可执行文件祖先中的 `data/goditing.db`，只读复制数据库与
`certs/ca.crt`、`certs/ca.key`（不复制其余配置）；浏览器 `localStorage` 的旧 `goditing_*`
键由 `frontend/src/utils/legacyStorage.ts` 迁移。改品牌名或数据目录时不得删除这段兼容逻辑。

## 5. 架构与数据流

```
Client ──▶ MITM Proxy (:8888/自定义) ──▶ Target
              │
              ├─ CaptureHandler ──▶ SQLite（单写线程）
              │        │  （拦截块后挂插件 preSend/postReceive 链，fail-open；写库后异步 annotate 打标）
              │        │
              │        └─ 命中拦截规则 ──▶ 内存队列 ──▶ UI Forward / Drop / Modify（30s 超时）
              │
              └─ Tauri events ──▶ tauriAdapter ──▶ stores ──▶ UI
                         └─▶ debug-only broadcast ──▶ webDebugAdapter（开发浏览器）
```

- 抓包 `request:captured` / `response:captured` 事件**不携带 body**；列表查询也不读 body，
  详情按需 `get_request`，响应先按 `Content-Encoding` 解压再 Base64。拦截队列快照
  `intercept:queueUpdated` 例外：其 `InterceptView` 携带 `body` / `requestBody` 供编辑。
- 高级过滤的「过滤设置 / Go 脚本」按 Apply 时当前页签互斥生效；弹窗外快速搜索、方法、Host、
  状态码分组在两种模式下都继续 AND。设置模式由前端执行元数据条件，再经 `filter_requests` 对
  当前已加载候选 IDs 异步执行正文搜索和 Scope；Go 模式只执行当前脚本，全停时零 IPC 直接通过。
  后端只返回匹配/失败 IDs，只有正文搜索或 Go 启用时才批量读 body。
- Scope 由「目标 → 目标域」显式保存，exclude 优先，只影响历史过滤和脚本 `InScope`；
  Go 是受信任本地脚本而非沙箱，按源码哈希缓存并分批执行，不引入 Go 应用后端。编辑器使用
  CodeMirror 6，脚本库最多一条 enabled、允许全停；瞬态/未保存脚本 Apply 时清空库启用选择。
- 事件：`request:captured`、`response:captured`、`proxy:statusChanged`
  （`{running, port, listeners:[{host,port,running}]}`）、`intercept:statusChanged`、
  `intercept:queueUpdated`、`request:updated`、`plugin:statusChanged`、`plugin:output`、
  `plugin:finding`。
- 前端请求事件 50ms 批量合并；响应事件可能早于批次到达，store 会暂存并在入表时合并。
  初始加载 1000 条，内存上限 2000 条，表格分页 50/100/200/500。
- 应用日志：tracing 事件经自定义 Layer（跳过 `dingdong_lib::logging*` 防递归）进有界
  channel，LogService worker 按录制开关门控、攒批（512 条/250ms）后经 `Db::submit_logs`
  走单写线程批量事务写 `app_logs`（每 64 批做容量治理，上限默认 64 万条），可同时滚动写
  文件（`logs/`，按天/按小时/不滚动）。录制状态持久化重启恢复；时长到时自动停止。
  「日志」页 500ms 轮询 `get_logs(after_id)` 增量刷新（无新增事件），支持级别/时间范围/
  大小写敏感/正则过滤（Rust 侧 regex 扫描，上限 10 万候选）、token 级语法高亮、行号开关、
  导出 .log/.csv（上限 5 万行）。配置在「设置 → 日志设置」：`log-settings.json`。
- 当前 IPC 契约共 **66 个命令、9 个事件**；浏览器调试桥白名单 **57 个命令**（排除
  `get_app_version`、`save_file_dialog`、`write_binary_file`、`delete_request`、
  `get_request_count`、`set_intercept_rules` 及日志写类命令 `save_log_settings`、
  `set_log_recording`、`clear_logs`——日志桥接为只读）。
- 站点地图：「目标 → 站点地图」按需经 `list_site_map` / `list_site_map_requests` 从全量
  历史聚合（只查 host/path 等元数据，不读 body），前端构建 域名→目录→URL 树；
  tab 激活或点刷新时拉取，无后台定时任务；右表单击行经报文详情弹窗查看完整报文。
- 完整命令/事件表见 [doc/ARCHITECTURE_SUMMARY.md](doc/ARCHITECTURE_SUMMARY.md)。

## 6. 硬约束

1. 后端只写 `frontend/src-tauri/`；仓库不存在 Go 后端，不得重新引入。
2. 构建只用 Tauri（`pnpm tauri build` / `make build`）。
3. 前端包管理只用 `pnpm`，不生成 `package-lock.json`、`yarn.lock`。
4. 图标只用 `@remixicon/vue`，业务组件按需直接导入；旧 `fas fa-*` 图标经
   `frontend/src/utils/fasIconMap.ts` 映射。`utils/iconUtils.ts` 当前无引用，不要新增依赖。
5. `RequestItem` 等公共类型从 `@/services/api` 导入；`frontend/src/types` 是历史重复定义，
   不要新增引用。
6. 路径别名 `@` 指向 `src/`，改动同步 `vite.config.ts` 与 `tsconfig.json`。
7. Vite `base` 必须保持 `'./'`。
8. 前端跨组件状态只经 store，组件不自行持有共享状态。
9. 前端与后端交互必须经 `CommunicationAdapter` / `ipcApiService`，不在组件里直接 `invoke`。
10. TypeScript `catch` 中 `error` 是 `unknown`，访问属性前先做类型收窄。
11. Rust 异步写库走 `Db` 单写线程；不要在命令/handler 中另开写连接。
12. 跨 IPC 的 body 一律 Base64；列表查询不得读取 `requests.body` / `responses.body`。
13. 旧库导入只在目标 DB 不存在时执行；源库只读，禁止修改 `data/`、`certs/` 中的旧文件。
14. 代码规模：全局 **≤500 行/文件**；Rust ≤400、TS/JS ≤350、Vue ≤400（`<script setup>` ≤200、
    `<style>` ≤250）、CSS ≤400、SQL/配置 ≤300；源码超限必须拆分；Markdown 超过 500 行仅
    `make check-size` 警告、不阻断（`file-length-limits.json` 中 `markdownBlocking: false`）；
    `file-length-baseline.json` 必须为空。
15. 修改后必须通过 `make verify`；打包变更还必须通过 `make build`。
16. 浏览器调试桥只能放在 `#[cfg(debug_assertions)]` 的 `web_debug` 模块，绑定 loopback，
    保留随机 token 与 Host/Origin 校验；不得把 8888 代理端口当作 UI 数据 API，release 不得监听。
17. 现行文档统一放在根目录 `doc/`；移动或改名该目录必须同步
    `scripts/file-length-limits.json` 的 `scan` / `exclude`，否则行数门禁会漏扫。

## 7. 数据库

- 最终 schema 集中在 `frontend/src-tauri/src/db/schema.rs`，不再使用独立迁移文件。
- 启动时 `CREATE TABLE/INDEX IF NOT EXISTS`，并按固定顺序维护：
  1. `ensure_columns`：只对 `requests` 用 `PRAGMA table_info` 补齐缺失列；
  2. Body 参数标记回填：每批 200 条处理旧数据；
  3. 通用回填：`data_sequence`、`date_time`、`status_code`、`response_length`；
  4. `INSERT OR IGNORE` 默认项目 `projects(id=1)`；
  5. 时间戳归一化：每次启动遍历 6 张表、22 个时间列，统一为 RFC3339。
- 旧库导入：仅在目标 DB 不存在时执行，通过 `rusqlite::backup` 复制并处理 WAL；
  只复制数据库与 `certs/ca.crt`、`certs/ca.key`，源库只读。导入后同样走上述启动维护。
- 列表 SQL 使用 `LEFT JOIN` 取最新响应且不选 body；详情才查 body。
- 新增字段：改 `schema.rs` + `RequestInsert`/`ResponseInsert` + 查询映射 + DTO，并补测试。

## 8. 常见陷阱

| # | 陷阱 | 正确做法 |
|---|---|---|
| 1 | 新增第二条通信层或直接 `invoke` | 走 `ipcApiService → tauriAdapter → tauriApi` |
| 2 | 用 npm / yarn 装依赖 | `pnpm` |
| 3 | 引入 FontAwesome / 图标字体 | `@remixicon/vue` 按需导入 |
| 4 | 从 `@/types` 或 `services/api/apiTypes` 导入 `RequestItem` | 从 `@/services/api` 导入 |
| 5 | 把 `base` 改成 `'/'` | 保持 `'./'` |
| 6 | `catch (e) { e.message }` | 先 `instanceof Error` 收窄 |
| 7 | 在列表 SQL 中选 `body` | 只查元数据，详情单独查 |
| 8 | 事件 payload 直接当嵌套对象读取 | `request:captured` 是平铺 DTO；必要时兼容 `payload.request` |
| 9 | 响应事件到达时请求尚未入列表就丢弃 | 用 `requests.ts` 的 pending 合并逻辑 |
| 10 | 认为 CA 装进系统目录 Chrome 就信任 | Linux Chrome 用 NSS 用户库（certutil），安装后重启浏览器 |
| 11 | 拦截转发时总是发送默认 `modified_response` | 只有用户实际编辑响应时才发送 |
| 12 | 对已解压的响应再次 gzip 解压 | 只认 gzip 魔数，不只看 `Content-Encoding` 头 |
| 13 | 升级 TypeScript 大版本 | 锁定 `~5.1.6`（与 vue-tsc 1.8.27 兼容） |
| 14 | v-model 对象双向 watch 回声 | 同步前做内容相等比较，相同则跳过 |
| 15 | 用 Chrome dev 验证就认为 UI 完成 | 生产是 WebKitGTK，卡片切换/弹窗需在打包产物实测 |
| 16 | 修改前后端契约只改一侧 | 同步 `tauriApi`、adapter、DTO、事件与文档 |
| 17 | 在已删除的生成绑定目录里找 API | API 在 `frontend/src/services/api/tauriApi.ts` |
| 18 | 把重放器当完整请求编辑器 | 仅支持 Hex 字节编辑；没有新建/导入或表单编辑 |
| 19 | 认为拦截规则保存已持久化 | 保存命令目前只写内存，前端未落盘/未重启恢复 |
| 20 | 用 `logs/` 找运行日志 | 只有启用文件 sink（设置→日志设置）才滚动写 `logs/`；否则看 stderr 或日志页 |
| 21 | 移动 `doc/` 后忘记门禁配置 | 同步 `scripts/file-length-limits.json` |
| 22 | 按 RSA 假设实现证书逻辑 | 新 CA 为 ECDSA P-256；仅复用已有旧 RSA 根 CA |

## 9. 变更工作流

### 新增或修改 Tauri 命令
1. 在 `frontend/src-tauri/src/commands/` 实现并注册到 `lib.rs` 的 `invoke_handler`。
2. 在 `dto/` 定义返回结构（`serde::Serialize`，字段命名与前端约定一致）。
3. 在 `frontend/src/services/api/tauriApi.ts` 增加封装（该文件贴 350 行上限时，仿
   `filterTauriApi.ts` + `logTauriApi.ts` 先例：新建特性 API 文件 + `logAdapterBase`/
   `logWebDebugBase`/`logIpcBase` 基类链，只改三个类的 extends 子句）。
4. 在 `tauriAdapter.ts` / `ipcApiService.ts` 暴露方法；必要时更新 `CommunicationAdapter`。
5. 更新 `doc/ARCHITECTURE_SUMMARY.md` 的命令表与命令计数。

### 新增事件
1. 在 `events.rs` 加常量，后端 `app.emit(...)`。
2. `tauriApi.ts` 增加 `listen` 订阅并解包 `event.payload`。
3. adapter 注册回调，store/composable 消费。
4. 更新事件表、事件计数与文档。

### 新增前端组件
1. 按 `components/` 子目录职责放置。
2. 图标走 `@remixicon/vue` 按需导入；旧 `fas fa-*` 走 `fasIconMap.ts`。
3. 类型从 `@/services/api` 取；状态放 store，逻辑抽 composable，样式用 Tailwind。
4. 新文件立即满足行数门禁。

### 新增数据库字段或表
1. 改 `db/schema.rs` 与相关 INSERT/SELECT。
2. 同步 `RequestInsert`/`ResponseInsert`、查询映射、DTO、前端 `RequestItem`。
3. 补 Rust 测试（schema/查询/导入）。

### 提交前自检
```bash
cd frontend/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd frontend && pnpm run type-check && pnpm run lint
make check-size
cd frontend && pnpm tauri build --bundles deb   # 涉及打包/后端改动时
```

## 10. 现状与已知缺口

- Rust 测试 167 项：schema/导入、时间戳、列表不含 body、详情解压、CA 签发、代理 HTTP E2E、
  多监听启动/绑定回滚/配置保存回滚、拦截队列、重放与二进制 body 解码、二进制导出写盘、参数识别、
  Scope 匹配与 DNS 缓存、Go 脚本协议/执行/取消、脚本库唯一启停、按需正文搜索与异步过滤、
  日志设置校验/回退/时间格式展开、滚动文件 sink、app_logs 查询（级别/时间/搜索/正则/truncated）、
  容量治理、录制状态持久化。
- 前端 vitest 187 项：监听配置校验与事件合并、长按手势、调试桥适配层、表格导出列/格式化/文件名、
  截图目标与 data URL 解码、报文截图滚动偏移、高级过滤互斥投影与谓词、Go 字段补全、
  异步过滤候选收敛、目标域规则校验、过滤状态跨模块恢复、Hex 字节模型/列几何/选择映射/搜索裁剪、
  报文原始字节解析与编辑回写、Minimap 采样与导航、二进制重放映射、日志高亮 tokenizer 与
  搜索编译、日志 store 轮询合并/过滤参数、日志导出 .log/.csv 拼接转义。
- 表格工具：页脚导出当前页 XLSX（全部或选中行）、当前页表格截图（另存/剪贴板）、
  头部「弹窗查看表格」（自带搜索过滤、列配置、序号列/多选开关、全屏切换与分页，页脚可导出
  本页全部或选中行并截图，点击行仅同步选中、需点关闭按钮退出）；
  历史表格双击行打开「HTTP 报文详情」弹窗（复用主详情区全部布局与功能，支持全屏，遮罩/ESC/
  内容点击均不关闭；独显弹窗内双击同样生效）；报文区可截图当前正文可视区（含行号与滚动位置，
  另存或复制剪贴板，渲染视图禁用）；顶部主标签栏使用紧凑高度；
  桌面端依赖 `tauri-plugin-clipboard-manager`（能力
  `clipboard-manager:allow-write-image`）与 `write_binary_file` 命令。
- 重放：后端 `reqwest` 重发并保存记录/响应（30s 超时）；前端可在 Hex 视图双击字节编辑请求/响应，
  编辑会同步更新主详情、详情弹窗与重放器内容；二进制正文经 `requestBodyBase64` /
  `responseBodyBase64` 与 `body_base64` 保留原始字节；没有新建/导入请求界面，右上角
  「重放请求」按钮目前只打印日志。
- 高级过滤、目标域与 Go 脚本过滤已按 §5 落地；Go 脚本限制：源码 128 KiB、编译 60s、运行 15s、
  每批 100 条 / 32 MiB body、单流输出 1 MiB、脚本库 256 条 / 32 MiB、编译/运行并发 1、
  `GOPROXY=off` / `GOTOOLCHAIN=local`、目标 `go 1.20`。
- 设置页接通真实 IPC 的是证书管理（信息、下载页、安装）与日志设置（`log-settings.json`，
  含文件 sink 开关/目录/文件名/日期格式/滚动方式/时间格式/DB 上限）；代理设置只写 localStorage，
  其余 4 页为占位。项目 CRUD/导入导出是 prompt/alert/localStorage 的 mock。拦截规则保存仅写内存，
  前端未持久化。WebSocket 面板为 mock，后端未实现。帮助菜单链接占位。
- 日志系统已落地（§5）：「日志」页录制开关 + 时长自动停止 + 实时刷新；搜索（大小写敏感/
  正则）/级别过滤/时间范围；token 级高亮；行号开关；导出 .log/.csv；落 SQLite + 可选滚动
  文件。已知限制：DEBUG/TRACE 需 `RUST_LOG` 下调才进入日志系统（默认 info）；浏览器调试桥
  日志命令只读；导出上限 5 万行；搜索扫描上限 10 万候选；录制关闭期间的日志被丢弃不补写。
- 功能缺口：WebSocket 抓包、项目管理 CRUD、HAR/`.pproj` 导入导出、批量重放/session。
- 上游仅 HTTP/1.1；请求/响应全量缓冲；Windows/macOS 证书安装未真机验证；仅交付 Linux `.deb`。
- 顶部状态栏不展示内存/时间指标（内存采样未接入，后续按需加回）。
- `Cargo.toml` 的 `rust-version = "1.77"` 与实际依赖要求（≥1.86）不一致，当前按 Rust 1.97.1
  验证；修正字段需单独评审。
- 迁移前的历史资料在 `doc/legacy/`，不得作为当前实现依据。legacy、性能报告存档与 CHANGELOG
  旧条目中的 `docs/` 路径是历史记录，保持原样。

## 11. 文档索引

| 文件 | 定位 |
|---|---|
| `AGENTS.md` | 本文件，agent 权威说明 |
| `README.md` | 面向使用者：功能、安装、证书、数据路径、已知限制 |
| `CHANGELOG.md` | 版本历史 |
| `doc/QUICK_START.md` | 快速上手、无 UI 验收与 FAQ |
| `doc/ARCHITECTURE_SUMMARY.md` | 架构、模块、IPC 契约、性能设计 |
| `doc/PLUGIN_DEVELOPMENT.md` | 插件开发：manifest、Go 钩子 API、优先级链、前端接口、限额 |
| `doc/development-roadmap.md` | 版本能力时间线与后续方向 |
| `doc/PERF_SHOP.md` | perf-shop 电商靶站使用说明（性能测试用） |
| `doc/performance/` | 代理性能基线报告存档 |
| `doc/legacy/` | 迁移前历史资料（仅供行为参考，索引见 `doc/legacy/README.md`） |

根目录文档目录已由 `docs/` 更名为 `doc/`；历史归档中的 `docs/` 引用不再改写。
