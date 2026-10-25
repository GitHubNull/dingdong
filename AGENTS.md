# AGENTS.md

本文件是本仓库面向所有 AI 编码代理（Claude Code、Qoder、Codex、Cursor 等）的唯一权威说明。
事实优先级：**代码 > 本文件 > README.md > docs/**。发现本文件与代码不一致时，以代码为准，并顺手修正本文件。

## 1. 项目定位与愿景

**叮咚 (Goditing)** 是一款跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具。

- 用户：安全研究人员、渗透测试工程师、Web 开发者
- 形态：Wails v2 单进程桌面应用，Go 后端 + Vue 3 前端 + WebView2，支持 Windows / macOS / Linux
- 定位：覆盖 Burp Suite 中 Proxy 与 Repeater 的核心工作流，保持轻量、开箱即用，不追求企业级功能堆叠
- 边界：仅面向**已获授权**的测试目标

演进取向（是设计方向，不是进度承诺）：

| 阶段 | 主题 |
|---|---|
| Phase 1 | 代理与 UI 基础：MITM 代理、五区域布局、SQLite 持久化、前后端联通 |
| Phase 2 | 增强功能：请求拦截、重放器、请求列表增强、设置面板 |
| Phase 3 | 高级安全能力：插件生态（TypeScript / Python3 / Kotlin）、漏洞扫描 |
| Phase 4 | 便民能力：移动端代理自动配置、主题定制 |

本文件不写完成度百分比。进度以代码与 `git log` 为准，`docs/development-roadmap.md` 中"全部 100% 完成"一类的标注已过期，不要作为事实引用。

## 2. 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Wails v2 (v2.11.0) |
| 后端 | Go 1.23，module `goditing-wails` |
| 前端 | Vue 3.3 + TypeScript 5.1，Vite 4 |
| UI | Tailwind CSS 3.4（原子化，不依赖组件库） |
| 状态 | Pinia 2.1 |
| 图标 | `@remixicon/vue`（唯一允许的图标库） |
| 存储 | SQLite，`modernc.org/sqlite`（纯 Go，无 CGO） |
| 代理核心 | `github.com/homuler/mitm-go` |
| 日志 | 后端 `internal/utils/logger`（封装 logrus）；前端 `frontend/src/utils/logger` |
| 压缩 / 拖拽 | pako / split.js + vuedraggable |

## 3. 仓库地图：权威实现与遗留代码

本节优先级最高。仓库里同时存在两套后端代码，改错位置的代价最大。

### 3.1 权威实现（改动只发生在这里）

| 路径 | 职责 |
|---|---|
| `main.go` | Wails 入口：`//go:embed all:frontend/dist` 嵌入前端产物，注册 `App` 绑定 |
| `app.go` | `App` 结构体：服务装配（存储/证书/拦截/代理/重放）、主要 Wails 绑定方法、事件发射 |
| `cert_service.go` + `cert_install_{linux,windows,darwin}.go` | 证书绑定（`GetCACertificateInfo`/`InstallCACertificate`）与按平台安装到系统信任存储 |
| `internal/` | Go 业务实现，见 3.3 |
| `frontend/src/` | Vue 业务实现，见 3.4 |
| `frontend/wailsjs/` | Wails 自动生成的 JS 绑定，禁止手改 |
| `migrations/` | 数据库迁移脚本，001 到 007 全量在此，见第 7 节 |
| `wails.json`、`Makefile` | 构建配置入口 |

### 3.2 遗留代码（禁止作为实现参考）

Electron/IPC 时代的重复实现已清理：`backend/`（独立 module `goditing`）、`internal/{api,ipc,websocket}`、`frontend/src/main/`（Electron main/preload）、`*.backup`、`HelloWorld.vue` 均已删除，需要时从 git 历史取回。

仍留在仓库、但属于待清理债务的部分：

| 路径 | 说明 |
|---|---|
| `frontend/src/services/api/{vue3IPCAdapter,electronIPCAdapter,unixSocketClient,directIPCClient,ipcManager,ipcStatusMonitor,socketPaths,ipcApiService}.ts` | 指向已删除的本地 IPC 服务端，Wails 环境下由 `wailsAdapter` 接管。新功能不得走这些路径 |

当前生产链路只有一条：`components` → `stores` → `services/api/wailsAdapter.ts` → `app.go`。

### 3.3 后端分层（`internal/`）

- `proxy/` — 代理实现：`mitm_proxy.go` 是当前唯一主实现，`manager.go` 管理启停与状态
- `interceptor/` — 拦截队列、规则匹配、Forward / Drop / Modify
- `replay/` — 重放：`service.go`（编排）、`executor.go`（执行）、`session.go`（sequential / parallel / burst）
- `cert/` — 自签名根 CA 与按域名动态签发
- `storage/` — `sqlite.go`：请求/响应/重放记录持久化与迁移执行
- `models/` — Request / Response / InterceptRule / ReplayRecord 等
- `utils/` — `logger`、`response`、`serialization`、`validation`

### 3.4 前端分层（`frontend/src/`）

| 目录 | 职责 |
|---|---|
| `components/layout/` | 五区域可拖拽布局、折叠侧边栏、分割器、重放器专用布局 |
| `components/panels/` | 工具栏、拦截面板、内容面板、状态栏、HTTP/WebSocket 历史面板 |
| `components/intercept/` | 拦截编辑器、规则弹窗、报文搜索、请求修改弹窗 |
| `components/repeater/` | 原始请求列表、重放历史、重放控制、HTTP 报文查看 |
| `components/request-list/` | 请求表格、右键菜单、列配置、过滤器容器 |
| `components/common/` | JsonViewer、DiffViewer、MessagePane、ConfirmDialog 等通用件 |
| `components/modules/` | 代理 / 重放 / 设置三个功能模块 |
| `components/settings/` | 代理、证书、UI、性能、安全设置页 |
| `components/dynamic/` | 组件注册表与动态渲染 |
| `components/ui/` | 基础 UI 组件库（basic / display / feedback / form / navigation） |
| `components/status/`、`components/views/` | 状态组件与详情视图 |
| `composables/` | `useHttpViewer`、`useRequestFiltering`、`useRequestSelection`、`useDynamicComponents`、`useScaleControl`、`useToast`、`useConfirmDialog` |
| `services/api/` | 通信适配器层：接口、工厂、环境探测、各适配器实现 |
| `services/api.ts`、`services/wailsApi.ts` | API 汇总入口与 Wails 绑定封装 |
| `stores/` | `useRequestsStore`（主）、`useUIStore`（主）、`requests.ts`（历史兼容） |
| `types/` | `api.ts`、`ui.ts`、`common.ts`、`index.ts` |
| `utils/` | 图标、HTTP 报文格式化、编码、cURL 生成、过滤配置、日志 |

## 4. 命令

统一入口是 Makefile：

```bash
make install      # go mod download + frontend pnpm install
make dev          # wails dev：前后端热重载，并重新生成 wailsjs 绑定
make dev-frontend # 仅前端 Vite dev server，无 Go 后端
make build        # wails build，产物在 build/bin/
make test         # go test ./... + frontend vitest
make lint         # go fmt + go vet + eslint
make type-check   # vue-tsc --noEmit
make clean        # 清理 build/bin 与 frontend/dist
```

底层等价命令：

```bash
wails dev
wails build
cd frontend && pnpm install    # 依赖安装
cd frontend && pnpm run dev    # 仅前端
cd frontend && pnpm run type-check
cd frontend && pnpm run lint
go fmt ./... && go vet ./... && go test ./...
```

运行时产物路径都相对**进程工作目录**（见 `app.go` 的 `startup`，均已 gitignore）：

| 路径 | 内容 |
|---|---|
| `./data/goditing.db` | SQLite 数据库 |
| `./certs/` | 根 CA 与按域名签发的证书 |
| `./logs/` | 后端日志 |

从仓库根启动与从 `build/bin` 启动会落到不同目录。排查"历史记录为空 / 证书缺失"时先确认当前工作目录。代理端口固定 **8888**。

## 5. 架构与数据流

```
Client ──▶ MITM Proxy (:8888) ──▶ Target
              │
              ├─ RequestInterceptor ──▶ SQLite (data/goditing.db)
              │        │
              │        └─ 命中拦截规则 ──▶ interceptQueue ──▶ 前端等待 Forward / Drop / Modify
              │
              └─ runtime.EventsEmit ──▶ 前端 EventsOn ──▶ Pinia Store ──▶ UI
```

通信采用适配器模式，`frontend/src/services/api/communicationFactory.ts` 按运行环境选择实现：

| 适配器 | 状态 | 说明 |
|---|---|---|
| `wailsAdapter.ts` | 生产 | Wails 运行时直调 Go 方法 + 事件订阅 |
| `vue3IPCAdapter.ts` | 遗留 | Unix Domain Socket 直连旧后端 |
| `electronIPCAdapter.ts` | 遗留 | Electron preload IPC |

事件通道（以后端实际发射 + 前端订阅为准）：

| 事件 | 后端发射 | 前端订阅 |
|---|---|---|
| `request:captured` | 是 | 是 |
| `response:captured` | 是 | 是 |
| `proxy:statusChanged` | 是 | 是 |
| `intercept:statusChanged` | 是 | 是 |
| `intercept:queueUpdated` | 否（已知缺口） | 是 |

Wails 绑定方法（`app.go` + `cert_service.go`，共 26 个）：

- 代理：`StartProxy`、`StopProxy`、`GetProxyStatus`、`RestartProxy`
- 请求：`GetRequests`、`GetRequest`、`DeleteRequest`、`ClearRequests`、`GetRequestCount`
- 拦截：`EnableIntercept`、`DisableIntercept`、`GetInterceptStatus`、`ForwardInterceptedRequest`、`DropInterceptedRequest`、`ModifyInterceptedRequest`、`GetInterceptQueue`
- 重放：`ReplayRequest`、`GetReplayHistory`
- 文件：`OpenFileDialog`、`SaveFileDialog`
- 证书：`GetCACertificateInfo`、`InstallCACertificate`（在 `cert_service.go`）
- 系统：`GetSystemInfo`、`GetAppVersion`、`GetStatistics`、`OpenDevTools`

CA 证书下载走代理魔法域名：浏览器走代理访问 `http://goditing/` 直接返回根 CA PEM（在 `internal/proxy/mitm_proxy.go` 拦截，不入库、不转发）。

依赖方向（单向，禁止跨层或反向调用）：

```
components ──▶ stores ──▶ services/api ──▶ Wails 绑定 ──▶ app.go ──▶ internal/*
components ──▶ composables ──▶ services / stores
```

## 6. 硬约束

1. 修改 Go 逻辑只动根 `internal/`、`app.go`、`main.go`
2. 构建只用 `wails build`（或 `make build`）；`go build` 会产出缺少前端资源的空壳
3. 前端包管理只用 `pnpm`，不生成 `package-lock.json`、`yarn.lock`
4. 图标只用 `@remixicon/vue`，并经 `frontend/src/utils/iconUtils.ts` 统一管理
5. `RequestItem` 等公共类型只从 `@/types` 导入
6. 路径别名 `@` 指向 `src/`、`@wails` 指向 `wailsjs/`，改动必须同步 `frontend/vite.config.ts` 与 `frontend/tsconfig.json`
7. Vite `base` 必须保持 `'./'`
8. 前端状态只经 Pinia store（`useRequestsStore` / `useUIStore`），组件不自行持有跨组件状态
9. 前端与后端交互必须经 `CommunicationAdapter` 接口，不在组件里直连运行时
10. TypeScript `catch` 中 `error` 是 `unknown`，访问属性前必须先做类型收窄
11. Go 侧日志统一走 `internal/utils/logger`，不直接使用 `fmt.Println` 或裸 `logrus`
12. `frontend/wailsjs/` 由 Wails 生成，禁止手改；Go 接口变更后跑 `wails dev` 或 `wails build` 重新生成

## 7. 数据库与迁移

- 全部迁移脚本位于根 `migrations/`：`001_initial.sql` 到 `007_migrate_display_index_data.sql`
- `internal/storage/sqlite.go` 的 `migrate()` 中**硬编码**了这 7 个文件名，并按 `migrations`、`../migrations`、`../../migrations` 的顺序查找（兼容从仓库根或 `build/bin` 启动）
- 没有迁移版本表，幂等性依靠 `IF NOT EXISTS` 与 `duplicate column name` 容错

新增迁移必须同时改两处：

1. SQL 文件放进 `migrations/`，编号递增
2. 文件名登记进 `sqlite.go` 的 `migrations` 切片，保持顺序

## 8. 常见陷阱

| # | 陷阱 | 正确做法 |
|---|---|---|
| 1 | 在 `services/api/` 里续接本地 IPC 或新建第二套通信层 | 新功能一律走 `wailsAdapter` |
| 2 | 用 `go build` 验证构建 | `wails build`（需先装 Wails CLI） |
| 3 | 用 npm / yarn 装依赖 | `pnpm` |
| 4 | 引入 FontAwesome / Material Icons | `@remixicon/vue` |
| 5 | 从 `services/api/types` 等处导入 `RequestItem` | 从 `@/types` 导入 |
| 6 | 手改 `frontend/wailsjs/` | 改 Go 方法后重新生成 |
| 7 | 把 `base` 改成 `'/'` | 保持 `'./'` |
| 8 | `catch (e) { e.message }` | 先 `instanceof Error` 收窄 |
| 9 | 新增迁移只放文件、不登记到 `sqlite.go` | 两处同时改 |
| 10 | 把 `docs/development-roadmap.md` 的完成度当事实 | 以代码与 `git log` 为准 |
| 11 | 在 `wails.json` 里写嵌套 `frontend` 对象 | 必须用扁平 key（`frontend:build`、`wailsjsdir`），嵌套字段会被静默忽略 |
| 12 | 假设事件通道都正常 | `intercept:queueUpdated` 前端有订阅、后端未发射 |
| 13 | 写 `<i class="icon">` 或 `'fas fa-*'` 字符串类名当图标 | 工程不引入任何图标字体，类名渲染必为空白；图标一律用 `@remixicon/vue` 具名组件（名字先 grep `node_modules/@remixicon/vue/index.d.ts` 核实） |
| 14 | 升级 typescript 大版本 | `typescript` 锁定 `~5.1.6`（与 vue-tsc 1.8.27 兼容）；`^` 范围会装到 5.9.x 导致 `pnpm run type-check` 启动即崩 |
| 15 | v-model 双向 watch 回声循环：子组件 `watch(props.modelValue)` 里整体替换本地 ref，`watch(本地)` 里 `emit('update:modelValue', {...新对象})` | 每次同步都产生新对象引用 → 两端互相触发永不终止，web 进程 CPU 100%+内存秒涨直至整机卡死（生产 WebKit 实际发生）。对象类 v-model 同步前必须做内容相等比较，相同则跳过 |
| 16 | 用 Chrome dev 验证 Wails 界面就算完成 | 生产是 WebKitGTK：`<Transition mode="out-in">` 的 `transitionend` 可能永不触发（卡片永久空白），且回声类死循环只在有 localStorage 数据等特定触发条件下出现。涉及卡片切换/弹窗的改动必须在 `wails build` 产物里实测（可用 `systemd-run --user --scope -p MemoryMax=2G` 限额防卡死） |
| 17 | 认为「CA 装进系统信任存储」Chrome 就会信任 | Linux 上 Chrome/Edge 用 NSS 用户库（`~/.pki/nssdb`，certutil 导入），系统 CA 目录只影响 curl/OpenSSL——curl 通≠Chrome 通，HSTS 站点（如 zhihu）无法「继续前往」绕过。安装器必须在缺 certutil（libnss3-tools）时自动补齐并校验导入结果，且提示重启浏览器 |

## 9. 变更工作流

### 新增或修改 Go 绑定方法
1. 在 `app.go` 实现 `func (a *App) Xxx(...)`
2. 跑 `wails dev` 或 `wails build` 重新生成 `frontend/wailsjs/go/main/App.js`
3. 在 `frontend/src/services/wailsApi.ts` 增加封装
4. 在 `frontend/src/services/api/wailsAdapter.ts` 实现
5. 若属于新能力，同步 `frontend/src/services/api/communicationAdapter.ts` 接口（其余适配器至少保证编译通过）

### 新增事件通道
1. 后端 `runtime.EventsEmit(a.ctx, "domain:eventName", payload)`
2. `wailsApi.ts` 增加订阅方法
3. `wailsAdapter.ts` 转发
4. 在对应 Pinia store 中消费并驱动 UI

### 新增前端组件
1. 按 3.4 的表选对 `components/` 子目录
2. 图标走 `@remixicon/vue` 与 `iconUtils.ts`
3. 类型从 `@/types` 取
4. 状态放 Pinia，逻辑抽到 composable，样式用 Tailwind 原子类

### 新增数据库字段或表
1. 新迁移文件写进根 `migrations/`
2. 登记到 `sqlite.go` 的 `migrations` 切片
3. 同步 `internal/models/*`

### 提交前自检
```bash
go fmt ./... && go vet ./...
cd frontend && pnpm run type-check && pnpm run lint
wails build        # 或 make build
```

## 10. 现状与已知缺口

- 测试：Go 侧目前仅 `internal/interceptor` 有回归测试（并发请求-响应匹配、拦截队列释放、映射清理）；其余包没有 `*_test.go`。前端装了 vitest 但没有 `.spec.ts`，vitest 默认在无测试文件时退出码为 1，所以 `make test` 仍会失败，不代表代码有问题。新增核心逻辑时优先补测试。
- 文档漂移：`docs/requirements/*` 仍按旧的 `backend/...` 目录描述；`docs/development-roadmap.md` 顶部有状态校准段，历史章节保留原文。
- 功能缺口：
  - WebSocket：前端已有历史面板与消息组件，后端 `internal/proxy` 没有 WS 抓包实现
  - 项目管理：`ProjectManagementToolbar.vue` 存在，`app.go` 未暴露项目 CRUD 绑定（请求固定写 `project_id=1`）
  - 拦截队列事件：`intercept:queueUpdated` 前端订阅、后端未发射；拦截状态变化仅靠 `intercept:statusChanged`
  - 导入/导出：只有 `OpenFileDialog` / `SaveFileDialog`，没有 HAR 或 `.pproj` 项目文件实现
- 前端遗留：本地 IPC 适配器链路仍在，对端已删除，属待清理债务（不建议在功能开发中顺手删，需单独验证）。
- 路线图位置与剩余工作：见 `docs/development-roadmap.md` 顶部的「状态校准」段落。

## 11. 文档索引

| 文件 | 定位 |
|---|---|
| `AGENTS.md` | 本文件，agent 权威说明 |
| `CLAUDE.md`、`.qoder/AGENTS.md` | 指向本文件的指针 |
| `README.md` | 面向使用者：功能、安装、证书信任、FAQ |
| `docs/QUICK_START.md` | 快速上手 |
| `docs/ARCHITECTURE_SUMMARY.md` | 架构综述 |
| `docs/plugin-system-design.md`、`docs/project-management-design.md` | Phase 3 及后续的设计草案 |
| `docs/development-roadmap.md` | 路线图 + 顶部状态校准段（历史章节保留原文） |
| `tests/proxy_tests/` | Python 编写的代理行为测试脚本 |
