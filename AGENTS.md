# AGENTS.md

> **迁移期最高优先级（2026-10-26 起）**
>
> 本仓库正在从 **Wails v2 + Go** 完整迁移到 **Tauri v2 + Rust**。
>
> 1. 事实优先级：**用户当前明确指令 > `docs/rust-tauri-migration.md` + 本文件 > 新 Rust 代码 > 旧 Go/Wails 代码 > 其他历史文档**。
> 2. **Rust/Tauri 是唯一目标实现**；旧 Go/Wails 代码只作行为参考，**禁止新增或修复功能**，Phase 8 验收前不得删除。
> 3. 当前仓库仍保留可运行的 Wails 基线代码，Rust 代码尚未开始；这是过渡状态，不代表技术方向。
> 4. 旧文档中关于 Wails/Go 的“权威实现/完成度/构建方式”全部是历史背景，不得作为当前实现依据。
> 5. 动手前先读 `docs/rust-tauri-migration.md`；每个 Phase 完成时更新其中的状态表。

本文件是面向所有 AI 编码代理的唯一权威说明。发现本文件与代码不一致时：迁移期以 `docs/rust-tauri-migration.md` 的目标契约为准；已完成的 Rust 代码事实优先于旧文档，并同步修正文档。

## 1. 项目定位与使命

**叮咚 (Goditing)** 是一款跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具。

- 用户：安全研究人员、渗透测试工程师、Web 开发者
- 形态：Tauri v2 单进程桌面应用，Rust 后端 + Vue 3 前端 + 系统 WebView，支持 Windows / macOS / Linux
- 定位：覆盖 Burp Suite 中 Proxy 与 Repeater 的核心工作流，轻量、开箱即用
- 边界：仅面向**已获授权**的测试目标

**当前使命**：完成 Wails/Go → Tauri/Rust 全量迁移，验收标准：

1. 能正常编译、打包（本次 Linux 至少 `.deb`）；
2. 代理能抓 HTTP/HTTPS，MITM CA 可复用/安装；
3. 历史列表能显示请求与响应正文、headers、状态码、时长、大小；
4. 性能明显改善；
5. 现有 26 个后端能力全部移植（代理、历史、证书、拦截、重放、文件/系统）。

## 2. 当前迁移状态

| Phase | 内容 | 状态 |
|---|---|---|
| 0 | Git 基线 | 已完成 |
| 1 | 文档先行与使命校准 | 已完成（用户已确认） |
| 2 | Tauri 脚手架、打包冒烟、代码规模门禁 | 已完成（`.deb` 已产出并运行） |
| 3 | DB schema/导入、CA | 已完成（历史列表/详情已验证） |
| 4 | MITM 代理抓包 | 已完成（HTTP/HTTPS、启停/实时事件已验证） |
| 5 | 前端 Tauri 接入、历史正文显示、性能 | 已完成（本地缓存移除、分页/批处理/正文显示） |
| 6 | 代码规模门禁治理（拆分超限文件） | 已完成（基线 0；视觉回归并入 Phase 8） |
| 7 | 拦截、重放、证书、系统能力 | 已完成（队列/forward/drop/modify、重放、CA/文件/系统命令） |
| 8 | `.deb` 打包验收 | 已完成（2026-10-26：首启导入 179/138、HTTP/HTTPS、详情/大响应、拦截/重放、启停、300+ 请求性能） |
| 9 | 删除 Go/Wails、文档最终同步 | 待开始 |

**注意**：Phase 1 已完成并由用户确认；Phase 2 已完成脚手架、`.deb` 打包冒烟和代码规模门禁；Phase 3 已完成旧库/CA 导入、历史列表与详情正文验证；Phase 4 已完成 HTTP/HTTPS MITM 抓包、代理启停和实时事件验证；Phase 5 已完成前端历史性能改造（移除 localStorage 全量缓存、50ms 事件批处理、真正分页、表格高度自适应）。Phase 6 已完成全部超限文件拆分/死代码删除，代码规模基线为 0。Phase 7 已完成拦截队列（forward/drop/modify、30s 超时/事件）、重放服务（含 replay_records 持久化）、证书/文件/系统命令，并有 26 项 Rust 测试通过。Phase 8 已完成打包应用验收（详见 `docs/rust-tauri-migration.md` 3.1），下一步 Phase 9 删除旧 Go/Wails 并做文档最终同步；删除前旧实现仅作历史参考。

## 3. 目标技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2（2.12.x，Linux webkit2gtk-4.1） |
| 后端 | Rust（新代码在 `frontend/src-tauri/`） |
| 前端 | Vue 3.3 + TypeScript 5.1 + Vite 4 |
| UI | Tailwind CSS 3.4（原子类，不依赖组件库） |
| 状态 | Pinia 2.1 + `stores/requests.ts`（现有模块单例，Phase 6 视情况收敛） |
| 图标 | `@remixicon/vue`（唯一允许的图标库） |
| 存储 | SQLite，`rusqlite`（bundled） |
| 代理核心 | `hudsucker` 0.25（MITM，HTTP/2 客户端接入） |
| 日志 | Rust `tracing` + `tracing-subscriber`；前端现有 logger |
| 压缩 | flate2 / brotli / zstd（响应详情解码） |

### 旧技术栈（冻结）

Wails v2、Go 1.23、`go.mod`、`internal/`、`frontend/wailsjs/`、根目录 `main.go`/`app.go`/`cert_*.go` 等。它们仍是 Phase 8 前的可运行基线，但**不是目标实现**；只在确认历史行为时阅读。

## 4. 仓库地图

### 4.1 目标实现（Phase 2 起只改这里）

| 路径 | 职责 |
|---|---|
| `frontend/src-tauri/` | Rust 后端唯一入口（Phase 2 创建）：Tauri 配置、commands、events、state |
| `frontend/src-tauri/src/proxy/` | hudsucker 代理、证书 authority、抓包 handler、启停 |
| `frontend/src-tauri/src/db/` | schema、写线程、导入、查询、时间归一化 |
| `frontend/src-tauri/src/cert/` | CA 加载/生成/信息/平台安装 |
| `frontend/src-tauri/src/intercept/` | 拦截队列、规则 |
| `frontend/src-tauri/src/replay/` | 重放执行与历史 |
| `frontend/src/services/api/tauriApi.ts` | Tauri invoke/listen 封装（Phase 2 新增） |
| `frontend/src/services/api/tauriAdapter.ts` | CommunicationAdapter 的 Tauri 实现（Phase 2 新增） |
| `frontend/src/` | Vue 业务实现（保留；Phase 5/6 改造） |
| `scripts/check-file-length.mjs` 等 | 代码规模门禁（Phase 2 新增） |
| `docs/rust-tauri-migration.md` | 迁移唯一事实源 |

### 4.2 旧实现（冻结，Phase 9 删除）

| 路径 | 说明 |
|---|---|
| `main.go`、`app.go`、`cert_service.go`、`cert_install_*.go`、`signal_linux.go` | 旧 Wails 入口/绑定/证书安装 |
| `internal/` | 旧 Go 业务实现（proxy/storage/interceptor/replay/cert） |
| `go.mod`、`go.sum`、`wails.json` | 旧构建配置 |
| `frontend/wailsjs/` | Wails 生成绑定，禁止手改 |
| `frontend/src/services/wailsApi.ts`、`frontend/src/services/api/wailsAdapter.ts` | 旧通信层 |
| `frontend/src/services/api/{electronIPCAdapter,vue3IPCAdapter,unixSocketClient,directIPCClient,ipcManager,ipcStatusMonitor,socketPaths}.ts` | 旧本地 IPC 债务 |
| `migrations/`、`tests/proxy_tests/` | 旧 schema/测试资料；Phase 9 归档或删除 |

规则：

1. 不在旧 Go/Wails 路径新增或修复功能；只在必要时阅读历史行为。
2. 不把 `frontend/wailsjs/` 当新 API；Phase 9 删除。
3. 删除旧代码必须等 Phase 8 打包验收通过，并保留 git 基线。

## 5. 命令

### 5.1 目标命令（Phase 2 起逐步启用）

```bash
make install      # pnpm install + cargo fetch
make dev          # cd frontend && pnpm tauri dev
make dev-frontend # 仅 Vite
make build        # cd frontend && pnpm tauri build --bundles deb
make test         # cargo test + frontend test
make lint         # cargo fmt --check + clippy + eslint
make type-check   # vue-tsc --noEmit
make check-size   # 代码规模门禁
make verify       # fmt + clippy + type-check + lint + check-size + test
make clean        # 清理 target/dist
```

底层等价：

```bash
cd frontend && pnpm install
cd frontend && pnpm tauri dev
cd frontend && pnpm tauri build --bundles deb
cd frontend/src-tauri && cargo test
cd frontend && pnpm run type-check
```

### 5.2 运行时路径（目标）

Tauri 使用 `app_data_dir()`；支持 `GODITING_DATA_DIR` 覆盖：

| 路径 | 内容 |
|---|---|
| `<app_data>/data/goditing.db` | SQLite 数据库 |
| `<app_data>/certs/` | 根 CA 与按域名签发缓存 |
| `<app_data>/logs/` | Rust 日志 |

首次启动可从 `GODITING_LEGACY_DIR`、`./data`、`../data`、`../../data` 导入旧 DB/certs。代理默认端口 **8888**；验收用 8899（8888 可能被旧应用占用）。自动化验收可设 `GODITING_AUTOSTART_PROXY=1`、`GODITING_PROXY_PORT=8899`、`GODITING_AUTOSTART_INTERCEPT=1`。

### 5.3 过渡命令

根 Makefile 已在 Phase 2 切换为 Tauri 命令；旧 `go build` / `wails build` 不是迁移验收手段，只保留在 git 历史与 Phase 9 待删代码中。

## 6. 目标架构与数据流

```
Client ──▶ Tauri Rust MITM Proxy (:8888)
              │
              ├─ CaptureHandler ──▶ SQLite (app_data/data/goditing.db)
              │        │
              │        └─ 命中拦截规则 ──▶ 拦截队列 ──▶ 前端 Forward / Drop / Modify
              │
              └─ app.emit ──▶ 前端 listen ──▶ tauriApi ──▶ Pinia/store ──▶ UI
```

- 前端 → 后端：`components → stores → services/api (tauriApi/tauriAdapter) → invoke → Tauri commands → Rust modules`。
- 后端 → 前端：`app.emit(event, payload)` → `tauriApi` 解包 `event.payload` → adapter → store。
- 禁止组件直连 `invoke` 或创建第二套通信层。
- 响应与请求在 handler 实例内用 `pending` 关联；不要用全局 URL FIFO。

### 6.1 事件与 body 契约

事件：`request:captured`、`response:captured`、`proxy:statusChanged`、`intercept:statusChanged`、`intercept:queueUpdated`。

- 列表和事件**不带 body**；详情才查 body。
- 跨 IPC 的 body 一律 base64；响应详情先按 `Content-Encoding` 解压（gzip/deflate/br/zstd）。
- 列表 SQL 不读取 `requests.body` / `responses.body`。
- 前端 `decodeResponseBody` 统一处理请求体/响应体；二进制保持 base64。

### 6.2 数据库

- 最终 schema 在 `frontend/src-tauri/src/db/schema.rs`，不再执行旧 003–007 `ALTER`。
- 启动：`CREATE TABLE IF NOT EXISTS` + `PRAGMA table_info` 补缺列 + 建索引 + 回填。
- 导入：目标库不存在时用 `rusqlite::backup` 从旧库复制；源库只读；复制 `certs/ca.crt`/`ca.key`。
- 旧时间戳（Go `time.Time.String()`，含 `m=+...`）必须归一化为 RFC3339。
- 写线程单连接 + 有界队列；`last_insert_rowid()`；`next_sequence = MAX(sequence_number)` 初始化。

## 7. 前端分层（目标）

| 目录 | 职责 |
|---|---|
| `components/layout/` | 五区域布局、折叠侧栏、分割器、重放专用布局 |
| `components/panels/` | 工具栏、拦截、内容、状态栏、HTTP/WS 历史 |
| `components/request-list/` | 请求表格、右键菜单、列配置、过滤器 |
| `components/repeater/` | 原始请求列表、重放历史/控制、HTTP 报文查看 |
| `components/intercept/` | 拦截编辑器、规则、搜索、修改弹窗 |
| `components/settings/` | 代理、证书、UI、性能、安全设置 |
| `components/common/`、`components/ui/` | 通用件与基础 UI 库 |
| `composables/` | 过滤、选择、动态组件、Toast、Confirm、缩放 |
| `services/api/` | 通信适配器与 `tauriApi`（新） |
| `stores/` | `requests.ts`、`useUIStore.ts`（Pinia/模块单例） |
| `types/` | 公共类型；`RequestItem` 等只从 `@/types` 导入 |
| `utils/` | 图标、HTTP 格式化、编码、cURL、日志 |

数据路径：列表加载元数据（无 body）→ 点击详情 `get_request` → `convertToRequestItem` 解码请求/响应正文 → 视图。

## 8. 硬约束

1. 新 Go 逻辑不再开发；迁移期 Rust 代码只放 `frontend/src-tauri/`。
2. 构建只用 Tauri（`pnpm tauri build` / `make build`）；不用 `go build`。
3. 前端包管理只用 `pnpm`，不生成 npm/yarn lock。
4. 图标只用 `@remixicon/vue`，经 `iconUtils.ts` 管理；禁止图标字体/`<i class="fa">`。
5. `RequestItem` 等公共类型只从 `@/types` 导入。
6. 路径别名 `@` 指向 `src/`；`@wails` 只存在于旧兼容层，Phase 9 删除；改动同步 `vite.config.ts` 与 `tsconfig.json`。
7. Vite `base` 必须保持 `'./'`。
8. 状态经 stores/Pinia；组件不持有跨组件状态。
9. 前端与后端交互必须经 `tauriApi`/`CommunicationAdapter`；组件不直连 `invoke`。
10. TypeScript `catch` 中 `error` 是 `unknown`，访问属性前先收窄。
11. Rust 日志统一 `tracing`；禁止裸 `println!`/`fmt.Println`。
12. **代码规模门禁（不豁免）**：
    - 全局手写源码 ≤500 行/文件；
    - Rust ≤400 行/文件（`mod.rs` ≤150，函数建议 ≤100）；
    - TS/JS ≤350 行/文件；Vue SFC ≤400 行（`<script setup>` ≤200、`<style>` ≤250）；
    - CSS ≤400 行/文件；SQL/手写配置 ≤300 行/文件；
    - `make check-size` 必须通过；`file-length-baseline.json` 只减不增，最终为空；
    - 超限优先拆子组件/composable/模块，先删死代码，不做机械切割。
13. 数据库结构以 Rust `db/schema.rs` 为准；不恢复旧迁移执行器。
14. CA 复用现有 `certs/`；仅缺失时生成；不要把 CA 私钥写进 git。
15. 事件/body 遵守第 6.1 节；列表和事件不得带全量正文。
16. 不在 Phase 8 验收前删除旧 Go/Wails 基线。
17. 不宣称旧版本也不存在的能力（上游 HTTP/2、WebSocket 抓包等）。

## 9. 常见陷阱

| # | 陷阱 | 正确做法 |
|---|---|---|
| 1 | 继续在 `services/api/` 旧 IPC 或新开第二套通信层 | 新功能一律 `tauriApi`/`tauriAdapter` |
| 2 | 用 `go build` 验证构建 | `pnpm tauri build --bundles deb` |
| 3 | 用 npm/yarn 装依赖 | `pnpm` |
| 4 | 引入 FontAwesome/类名字符串图标 | `@remixicon/vue` 具名组件 |
| 5 | 从 `services/api/types` 导入 `RequestItem` | 从 `@/types` 导入 |
| 6 | 手改 `frontend/wailsjs/` 或生成文件 | Phase 9 删除；新 API 走 Tauri |
| 7 | 把 Vite `base` 改成 `'/'` | 保持 `'./'` |
| 8 | `catch (e) { e.message }` | 先 `instanceof Error` 收窄 |
| 9 | 认为旧 Wails 文档仍权威 | 读 `docs/rust-tauri-migration.md` + 本文件 |
| 10 | 在 Go 侧顺手修 bug | 记录行为，Phase 4/7 在 Rust 实现 |
| 11 | 列表/事件携带全量 body | 元数据列表 + 详情按需 |
| 12 | 用全局 URL FIFO 关联响应 | handler 实例内 `pending` |
| 13 | 直接把 Rust `Vec<u8>` 当 body 返回 | 先 base64 编码；前端再解码 |
| 14 | Tauri 下按 `window.go` 检测环境 | 先检测 `window.__TAURI_INTERNALS__` |
| 15 | 监听 Tauri 事件后不解包 payload | `event.payload` |
| 16 | 沿用旧库 Go 时间戳直接 `new Date()` | 导入时归一化 RFC3339 |
| 17 | 假设 8888 可用 | 检查占用，验收用 8899 |
| 18 | 为过门禁机械切碎代码 | 语义拆分；死代码直接删 |
| 19 | 把抓包 DB/CA 私钥/日志提交 git | 已在 `.gitignore`；提交前检查 |
| 20 | 在 Phase 2 前创建 Rust 代码 | 先完成 Phase 1 文档并获用户确认 |

## 10. 变更工作流

### 新增/修改 Tauri 命令

1. Rust `frontend/src-tauri/src/commands/` 实现，注册 `invoke_handler`；
2. `tauriApi.ts` 增加封装；
3. `tauriAdapter.ts`/store 消费；
4. 确保单文件 ≤ 语言上限，补测试；
5. 更新 `docs/rust-tauri-migration.md` 契约（若接口变化）。

### 新增事件

1. Rust `app.emit("domain:event", payload)`；
2. `tauriApi` 注册 `listen` 并解包 payload；
3. adapter/store 消费；
4. 更新契约文档。

### 新增前端组件

1. 按第 7 节选目录；
2. 图标走 remixicon + `iconUtils.ts`；
3. 类型从 `@/types`；
4. 状态放 store，逻辑抽 composable，样式用 Tailwind；
5. Vue SFC ≤400 行；超限拆子组件/composable/样式。

### 新增数据库字段/表

1. 改 Rust `db/schema.rs`；
2. 用 `PRAGMA table_info` 做幂等补列；
3. 同步 `dto.rs`/前端类型；
4. 补 DB 测试。

### 提交前自检

```bash
cd frontend/src-tauri && cargo fmt --check && cargo clippy -- -D warnings && cargo test
cd frontend && pnpm run type-check && pnpm run lint && pnpm run build
make check-size
cd frontend && pnpm tauri build --bundles deb
```

## 11. 现状与已知缺口

- **迁移尚未完成**：当前仍以 Wails 基线为主，Rust 代码未开始；以 `docs/rust-tauri-migration.md` 的状态表为准。
- WebSocket 抓包：旧后端也没有；前端面板保留，属已知缺口。
- 项目管理：`ProjectManagementToolbar.vue` 存在，但旧后端未暴露 CRUD；迁移后仍为缺口。
- 导入/导出：只有文件对话框，没有 HAR/`.pproj` 实现。
- 批量重放/session 模式：旧后端未绑定 UI。
- 上游 HTTP/2、流式转发：与旧实现一致，全量缓冲。
- Windows/macOS：代码按 cfg 实现，本次仅 Linux 实测安装包。
- 旧前端超限文件：当前基线 56 个文件（含语言/块超限），Phase 6 拆分/删除；基线只减不增，最终为空。

## 12. 文档索引

| 文件 | 定位 |
|---|---|
| `docs/rust-tauri-migration.md` | 迁移唯一事实源（先读） |
| `AGENTS.md` | 本文件，agent 权威说明 |
| `CLAUDE.md` | 指向本文件与迁移事实源的指针 |
| `README.md` | 用户文档；顶部迁移公告 |
| `docs/ARCHITECTURE_SUMMARY.md` | 目标架构 + 历史 Wails 架构 |
| `docs/QUICK_START.md` | 目标命令 + 历史快速开始 |
| `docs/development-roadmap.md` | 迁移阶段 + 历史路线图 |
| `docs/requirements/*` | 历史需求资料，仅行为参考 |
| `tests/proxy_tests/` | 旧 REST/代理测试脚本，历史资料 |

> 每完成一个 Phase，更新第 2 节状态表与 `docs/rust-tauri-migration.md`；Phase 9 完成后移除迁移期横幅，改为最终 Rust/Tauri 版说明。
