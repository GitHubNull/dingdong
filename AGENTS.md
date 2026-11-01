# AGENTS.md

本文件是本仓库面向所有 AI 编码代理（Claude Code、Qoder、Codex、Cursor 等）的唯一权威说明。
事实优先级：**代码 > 本文件 > README.md > docs/**。发现本文件与代码不一致时，以代码为准，并顺手修正本文件。

## 1. 项目定位

**叮咚 (Dingdong)** 是一款跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具。

- 用户：安全研究人员、渗透测试工程师、Web 开发者
- 形态：Tauri v2 单进程桌面应用，Rust 后端 + Vue 3 前端 + 系统 WebView
- 定位：覆盖代理与重放的核心工作流，保持轻量、开箱即用
- 边界：仅面向**已获授权**的测试目标

## 2. 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2（Rust crate 2.12.x） |
| 后端 | Rust 1.97，MITM 代理 `hudsucker 0.25` |
| 前端 | Vue 3.3 + TypeScript ~5.1.6，Vite 4 |
| UI | Tailwind CSS 3.4（原子化，不依赖组件库） |
| 状态 | Pinia 2.1 |
| 图标 | `@remixicon/vue`（唯一允许的图标库） |
| 存储 | SQLite，`rusqlite` bundled + WAL，单写线程 |
| TLS | `rustls` + `rcgen`（复用 RSA 根 CA，按域名签发 ECDSA 叶证书） |
| 重放 | `reqwest`（rustls，不自动解压） |

## 3. 仓库地图

| 路径 | 职责 |
|---|---|
| `frontend/src/` | Vue 业务实现 |
| `frontend/src-tauri/` | Rust 后端、Tauri 配置、capabilities、图标 |
| `frontend/src-tauri/src/commands/` | Tauri 命令（代理/请求/拦截/重放/证书/系统/文件） |
| `frontend/src-tauri/src/proxy/` | hudsucker MITM、CA authority、捕获 handler、跳过规则 |
| `frontend/src-tauri/src/intercept/` | 内存队列、规则匹配、拦截 DTO |
| `frontend/src-tauri/src/replay/` | 重放执行与历史 |
| `frontend/src-tauri/src/filter/` | 候选 ID 高级搜索、Scope 与 Go 过滤编排 |
| `frontend/src-tauri/src/filter_script/` | Go 编译缓存、分批执行与脚本库 |
| `frontend/src-tauri/src/scope/` | 目标域模型、存储、匹配与 DNS 缓存 |
| `frontend/src-tauri/src/db/` | schema、单写线程、查询、时间归一化、旧库导入 |
| `frontend/src-tauri/src/cert/` | CA 加载/生成、信息、Linux/macOS/Windows 安装 |
| `frontend/src/services/api/` | 通信层：Tauri/开发 Web adapter、`ipcApiService`、类型与映射 |
| `frontend/src/stores/` | 请求列表、事件批处理、统计与筛选状态 |
| `scripts/check-file-length.mjs` | 单文件行数门禁 |
| `docs/legacy/` | 迁移前历史资料，仅供行为参考 |

前端分层（单向依赖）：

```
components ──▶ stores ──▶ services/api/ipcApiService ──▶ adapterFactory
components ──▶ composables ──▶ services / stores                │
                                      ├─ tauriAdapter ──▶ tauriApi ──▶ invoke/listen
                                      └─ webDebugAdapter ──▶ HTTP/WS（仅开发浏览器）
```

组件不得直接 `invoke`；所有后端调用经 `ipcApiService` / adapter。

## 4. 命令

统一入口是 Makefile：

```bash
make install      # pnpm install + cargo fetch
make dev          # pnpm tauri dev（窗口 + Vite 热更新）
make dev-frontend # 仅前端 Vite dev server（无后端）
# DINGDONG_WEB_DEBUG=1 make dev：额外启用本机浏览器完整调试桥（127.0.0.1:1421）
make build        # pnpm tauri build --bundles deb
make test         # cargo test + vitest（无测试文件时通过）
make lint         # cargo fmt --check + clippy -D warnings + eslint
make type-check   # vue-tsc --noEmit
make check-size   # 单文件行数门禁
make verify       # type-check + lint + check-size + test
make bench        # 代理端到端吞吐基准（3 runs，需 DISPLAY）
make bench-quick  # 代理吞吐基准冒烟（需 DISPLAY）
make clean        # 清理 target 与 dist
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
| 脚本库/缓存 | `app_data_dir()/config/request-filter-scripts.json`、`filter-script-cache/` |
| 日志 | stderr（开发时可在终端查看） |

环境变量：`DINGDONG_DATA_DIR` 覆盖数据目录；`DINGDONG_LEGACY_DIR` 指定旧库导入来源；
`DINGDONG_AUTOSTART_PROXY=1` 用于无 UI 验收，配 `DINGDONG_PROXY_PORT=8899` 时临时只监听
`0.0.0.0:8899`（不写配置文件），否则按 `config/proxy.json` 启动；
`DINGDONG_AUTOSTART_INTERCEPT=1` 自动开启拦截。默认监听 `0.0.0.0:8888`，可配置多条监听地址。
`DINGDONG_WEB_DEBUG=1` 仅在 debug 构建启用浏览器调试桥；`DINGDONG_WEB_DEBUG_PORT`
覆盖默认 **1421**，服务只绑定 loopback，release 设置这些变量无效。

启动时若新库不存在，会依次查找 `DINGDONG_LEGACY_DIR`、同级旧品牌目录
`com.goditing.desktop`、当前目录/可执行文件祖先中的 `data/goditing.db`，只读复制数据库并
迁移 `certs/ca.crt`、`ca.key`；改品牌名或数据目录时不得删除这段兼容逻辑。

## 5. 架构与数据流

```
Client ──▶ MITM Proxy (:8888/自定义) ──▶ Target
              │
              ├─ CaptureHandler ──▶ SQLite（单写线程）
              │        │
              │        └─ 命中拦截规则 ──▶ 内存队列 ──▶ UI Forward / Drop / Modify（30s 超时）
              │
              └─ Tauri events ──▶ tauriAdapter ──▶ stores ──▶ UI
                         └─▶ debug-only broadcast ──▶ webDebugAdapter（开发浏览器）
```

- 列表与事件**不携带 body**；详情按需 `get_request`，响应先按 `Content-Encoding` 解压再 Base64。
- 高级过滤的「过滤设置 / Go 脚本」按 Apply 时当前页签互斥生效；弹窗外快速搜索、方法、Host、
  状态码分组在两种模式下都继续 AND。设置模式由前端执行元数据条件，再经 `filter_requests` 对
  当前已加载候选 IDs 异步执行正文搜索和 Scope；Go 模式只执行当前脚本，全停时零 IPC 直接通过。
  后端只返回匹配/失败 IDs，只有正文搜索或 Go 启用时才批量读 body。
- Scope 由「目标 → 目标域」显式保存，exclude 优先，只影响历史过滤和脚本 `InScope`；
  Go 是受信任本地脚本而非沙箱，按源码哈希缓存并分批执行，不引入 Go 应用后端。编辑器使用
  CodeMirror 6，脚本库最多一条 enabled、允许全停；瞬态/未保存脚本 Apply 时清空库启用选择。
- 事件：`request:captured`、`response:captured`、`proxy:statusChanged`
  （`{running, port, listeners:[{host,port,running}]}`）、`intercept:statusChanged`、
  `intercept:queueUpdated`。
- 前端请求事件 50ms 批量合并；响应事件可能早于批次到达，store 会暂存并在入表时合并。
- 完整命令/事件表见 [docs/ARCHITECTURE_SUMMARY.md](docs/ARCHITECTURE_SUMMARY.md)。

## 6. 硬约束

1. 后端只写 `frontend/src-tauri/`；仓库不存在 Go 后端，不得重新引入。
2. 构建只用 Tauri（`pnpm tauri build` / `make build`）。
3. 前端包管理只用 `pnpm`，不生成 `package-lock.json`、`yarn.lock`。
4. 图标只用 `@remixicon/vue`，经 `frontend/src/utils/iconUtils.ts` 统一管理。
5. `RequestItem` 等公共类型只从 `@/types` 或 `@/services/api` 导入。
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

## 7. 数据库

- 最终 schema 集中在 `frontend/src-tauri/src/db/schema.rs`，不再使用独立迁移文件。
- 启动时 `CREATE TABLE/INDEX IF NOT EXISTS`，并用 `PRAGMA table_info` 补齐缺失列。
- 旧库导入：`rusqlite::backup` 复制，处理 WAL；时间戳归一化为 RFC3339；
  回填 `data_sequence`、`date_time`、`status_code`、`response_length`。
- 列表 SQL 使用 `LEFT JOIN` 取最新响应且不选 body；详情才查 body。
- 新增字段：改 `schema.rs` + `RequestInsert`/`ResponseInsert` + 查询映射 + DTO，并补测试。

## 8. 常见陷阱

| # | 陷阱 | 正确做法 |
|---|---|---|
| 1 | 新增第二条通信层或直接 `invoke` | 走 `ipcApiService → tauriAdapter → tauriApi` |
| 2 | 用 npm / yarn 装依赖 | `pnpm` |
| 3 | 引入 FontAwesome / 图标字体 | `@remixicon/vue` |
| 4 | 从 `services/api/types` 等处导入 `RequestItem` | 从 `@/types` 或 `@/services/api` 导入 |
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

## 9. 变更工作流

### 新增或修改 Tauri 命令
1. 在 `frontend/src-tauri/src/commands/` 实现并注册到 `lib.rs` 的 `invoke_handler`。
2. 在 `dto/` 定义返回结构（`serde::Serialize`，字段命名与前端约定一致）。
3. 在 `frontend/src/services/api/tauriApi.ts` 增加封装。
4. 在 `tauriAdapter.ts` / `ipcApiService.ts` 暴露方法；必要时更新 `CommunicationAdapter`。
5. 更新 `docs/ARCHITECTURE_SUMMARY.md` 的命令表。

### 新增事件
1. 在 `events.rs` 加常量，后端 `app.emit(...)`。
2. `tauriApi.ts` 增加 `listen` 订阅并解包 `event.payload`。
3. adapter 注册回调，store/composable 消费。
4. 更新事件表与文档。

### 新增前端组件
1. 按 `components/` 子目录职责放置。
2. 图标走 `@remixicon/vue` 与 `iconUtils.ts`。
3. 类型从 `@/types` 取；状态放 store，逻辑抽 composable，样式用 Tailwind。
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

- Rust 测试 117 项：schema/导入、时间戳、列表不含 body、详情解压、CA 签发、代理 HTTP E2E、
  多监听启动/绑定回滚/配置保存回滚、拦截队列、重放、二进制导出写盘、参数识别、Scope
  匹配与 DNS 缓存、Go 脚本协议/执行/取消、脚本库唯一启停、按需正文搜索与异步过滤。
- 前端 vitest 110 项：监听配置校验与事件合并、长按手势、调试桥适配层、表格导出列/格式化/文件名、
  截图目标与 data URL 解码、报文截图滚动偏移、高级过滤互斥投影与谓词、Go 字段补全、
  异步过滤候选收敛、目标域规则校验、过滤状态跨模块恢复。
- 表格工具：页脚导出当前页 XLSX（全部或选中行）、当前页表格截图（另存/剪贴板）、
  头部「弹窗查看表格」（自带搜索过滤、列配置、序号列/多选开关、全屏切换与分页，页脚可导出
  本页全部或选中行并截图，点击行仅同步选中、需点关闭按钮退出）；
  历史表格双击行打开「HTTP 报文详情」弹窗（复用主详情区全部布局与功能，支持全屏，遮罩/ESC/
  内容点击均不关闭；独显弹窗内双击同样生效）；报文区可截图当前正文可视区（含行号与滚动位置，
  另存或复制剪贴板，渲染视图禁用）；顶部主标签栏使用紧凑高度；
  桌面端依赖 `tauri-plugin-clipboard-manager`（能力
  `clipboard-manager:allow-write-image`）与 `write_binary_file` 命令。
- 功能缺口：WebSocket 抓包、项目管理 CRUD、HAR/`.pproj` 导入导出、批量重放/session。
- 上游仅 HTTP/1.1；请求/响应全量缓冲；Windows/macOS 证书安装未真机验证。
- 顶部状态栏不展示内存/时间指标（内存采样未接入，后续按需加回）。
- 迁移前的历史资料在 `docs/legacy/`，不得作为当前实现依据。

## 11. 文档索引

| 文件 | 定位 |
|---|---|
| `AGENTS.md` | 本文件，agent 权威说明 |
| `CLAUDE.md` | 指向本文件的指针 |
| `README.md` | 面向使用者：功能、安装、证书、数据路径、FAQ |
| `CHANGELOG.md` | 版本历史 |
| `docs/QUICK_START.md` | 快速上手与无 UI 验收 |
| `docs/ARCHITECTURE_SUMMARY.md` | 架构、模块、IPC 契约、性能设计 |
| `docs/development-roadmap.md` | 已能能力与后续方向 |
| `docs/PERF_SHOP.md` | perf-shop 电商靶站使用说明（性能测试用） |
| `docs/performance/` | 代理性能基线报告存档 |
| `docs/legacy/` | 迁移前历史资料（仅供行为参考，索引见 `docs/legacy/README.md`） |
