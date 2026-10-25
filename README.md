# 叮咚 (Goditing) - HTTP代理抓包与重放工具

<p align="center">
  <strong>跨平台 HTTP(S) 代理流量捕获、拦截与重放安全测试工具</strong>
</p>

> **迁移公告（2026-10-26）**
>
> 本仓库正在从 **Wails v2 + Go** 完整迁移到 **Tauri v2 + Rust**。
> 当前可运行的 Wails 版本是**过渡基线**，Rust 代码尚未开始；这不代表技术方向。
>
> - 迁移唯一事实源：[`docs/rust-tauri-migration.md`](docs/rust-tauri-migration.md)
> - 事实优先级：用户当前指令 > 迁移文档 + `AGENTS.md` > 新 Rust 代码 > 旧 Go/Wails 代码 > 其他历史文档
> - 旧 Wails 内容仅作历史/过渡参考，**禁止继续开发 Go 后端**
> - 代码规模门禁：全局单文件 ≤500 行，分语言限制更严（Rust ≤400、TS ≤350、Vue ≤400 等），超限拆分不豁免

## 迁移目标（当前使命）

- 后端：**Tauri v2 + Rust**，替代 Wails v2 + Go；
- 保留 Vue 3 前端与现有产品能力（代理、历史、证书、拦截、重放）；
- 验收：能编译打包、代理抓 HTTP/HTTPS、历史列表正确显示请求/响应正文、性能明显改善。

目标构建命令（Phase 2 起启用）：

```bash
cd frontend && pnpm install
cd frontend && pnpm tauri dev
cd frontend && pnpm tauri build --bundles deb
```

## 历史：Wails 过渡版本说明

> 以下内容描述当前仍可运行的 Wails 基线，仅用于过渡期安装/排障，**不是迁移后的目标实现**。
> 新开发请以 `docs/rust-tauri-migration.md` 和 `AGENTS.md` 为准，不要继续修改 Go/Wails 后端。

## 项目简介

叮咚是一款面向网络安全研究人员、渗透测试工程师和Web开发者的HTTP代理抓包工具。基于 **Wails v2** 框架构建，Go后端提供高性能代理服务，Vue3前端提供现代化交互界面，支持Windows、macOS、Linux跨平台运行。

### 核心能力

- **HTTP/HTTPS 代理抓包** - 基于mitm-go库的MITM代理，默认端口8888，支持所有HTTP方法
- **请求拦截** - 类Burp Suite的请求拦截机制，支持Forward/Drop/Modify操作，规则匹配拦截
- **请求重放 (Repeater)** - 完整的Repeater模块，支持单次/批量重放，历史记录追踪，并发/延迟配置
- **实时通信** - Wails事件系统实现前后端实时数据推送（request:captured, response:captured, proxy:statusChanged, intercept:statusChanged）
- **数据持久化** - SQLite (modernc纯Go实现) 存储请求/响应数据，20+字段完整记录
- **五区域可调整布局** - 上/下/左/右/中五区域拖拽布局，可折叠侧边栏
- **多视图HTTP报文查看** - Headers/Body/Raw多视图，JSON自动格式化，搜索高亮
- **请求列表增强** - 自适应列宽(5级响应式)、右键上下文菜单、多选操作、颜色标记/备注
- **设置面板** - 代理设置、证书设置、UI设置、性能设置、安全设置

## 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 桌面框架 | Wails v2 | Go + WebView2，轻量级跨平台方案 |
| 后端 | Go 1.23 | 模块名: goditing-wails，代理/拦截/重放/存储 |
| 前端 | Vue 3.3 + TypeScript 5.1 | Vite 4 构建，响应式UI |
| UI样式 | Tailwind CSS 3.4 | 原子化CSS，快速构建界面 |
| 状态管理 | Pinia 2.1 | Vue3官方推荐，useRequestsStore + useUIStore |
| 图标 | @remixicon/vue 4.6 | 唯一允许的图标库 |
| 数据库 | SQLite (modernc 1.28) | 纯Go实现，无需CGO |
| 代理核心 | mitm-go | 专业MITM代理库，默认端口8888 |
| 通信架构 | Wails Runtime | 适配器模式(WailsAdapter/Vue3IPC/ElectronIPC) |
| 日志 | logrus + 自定义logger | Go后端结构化日志 |
| 压缩 | pako | 请求/响应体解压缩 |
| 拖拽 | split.js + vuedraggable | 布局拖拽和列表排序 |
| 构建工具 | Vite 4 + Wails CLI | 前端开发与构建，必须wails build |

## 功能特性

### 代理服务
- HTTP/HTTPS透明代理（默认端口8888）
- 自签名根CA证书，动态域名证书生成
- 所有HTTP方法支持（GET/POST/PUT/DELETE/PATCH等）
- WebSocket流量捕获

### 请求拦截
- 拦截开关控制，状态指示器
- 拦截队列管理，实时队列更新
- Forward / Drop / Modify 操作
- URL模式、HTTP方法、内容类型、主机名等拦截规则配置
- 批量转发/丢弃
- 请求修改后转发（ModifiedRequest/ModifiedResponse）
- 拦截超时自动转发（30秒）

### 请求重放 (Repeater)
- 原始请求列表管理
- 重放历史记录追踪
- HTTP报文多视图查看（Headers / Body / Raw）
- 重放控制面板（次数、并发、延迟配置）
- 批量重放模式（sequential/parallel/burst）
- 过滤匹配功能
- 请求修改后重放

### UI布局
- 五区域可调整布局（上/下/左/右/中）
- 可折叠侧边栏，三种显示模式
- 重放器专用布局（ResizableRepeaterLayout）
- 请求列表自适应列宽（5级响应式宽度）
- 右键上下文菜单（发送到重放器、复制cURL等）
- 多选操作（Ctrl+点击/Shift+点击）
- 颜色标记和备注功能
- 状态栏（代理状态、请求统计、缩放控制）

### 数据管理
- SQLite数据持久化
- 请求/响应完整存储（20+字段，含端口/IP/UserAgent/Referrer等）
- 项目管理
- 文件导入/导出

### 设置面板
- 代理设置（端口、HTTPS开关）
- 证书设置
- UI设置（字体、缩放）
- 性能设置
- 安全设置

## 快速开始（旧 Wails 过渡版，新工作请看顶部目标命令）

> 以下 Go/Wails 命令只用于运行当前过渡版本；迁移后的新工作请使用顶部「迁移目标」中的 Tauri 命令。

### 环境要求

- Go 1.23+
- Node.js 18+
- pnpm（前端包管理，不要使用yarn或npm）
- Wails CLI v2 (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)

### 开发模式

```bash
# 安装前端依赖
cd frontend && pnpm install

# 启动开发模式（Wails热重载）
wails dev
```

开发模式下，Wails会自动启动Vite开发服务器并提供前端热重载。Go后端方法可通过Wails绑定直接在前端调用。

### 构建生产包

```bash
# 构建可分发的桌面应用（必须使用wails build）
wails build
```

构建产物位于 `build/bin/` 目录。

### 常用命令

```bash
# 前端开发服务器（仅前端热重载，无Go后端）
cd frontend && pnpm run dev

# 前端类型检查
cd frontend && pnpm run type-check

# 前端代码检查
cd frontend && pnpm run lint

# 前端单元测试
cd frontend && pnpm run test

# 后端代码格式化
go fmt ./...

# 后端代码静态检查
go vet ./...

# 后端单元测试
go test ./...
```

> **注意**：本项目使用Wails框架，必须使用 `wails build` 而非 `go build` 来构建应用。前端包管理使用 `pnpm`，不是 yarn 或 npm。

## 项目结构

```
├── main.go                  # Wails应用入口
├── app.go                   # App结构体，Wails绑定方法（代理控制/请求管理/拦截/重放等）
├── go.mod                   # Go模块定义 (goditing-wails)
├── wails.json               # Wails项目配置
├── Makefile                 # 构建脚本
│
├── internal/                # Go后端核心逻辑
│   ├── proxy/               # 代理服务
│   │   ├── mitm_proxy.go    # MITM代理实现（mitm-go库）
│   │   ├── http_proxy.go    # HTTP代理实现
│   │   ├── manager.go       # 代理管理器
│   │   └── interface.go     # 代理接口定义
│   ├── interceptor/         # 请求拦截器
│   │   └── request_interceptor.go  # 拦截队列/规则/Forward/Drop/Modify
│   ├── replay/              # 请求重放
│   │   ├── service.go       # 重放服务（单次/批量/会话管理）
│   │   ├── executor.go      # 请求执行器
│   │   └── session.go       # 会话管理（并行/串行/突发模式）
│   ├── cert/                # 证书管理
│   │   └── simple_manager.go  # 自签名根CA + 动态域名证书
│   ├── storage/             # 数据存储
│   │   └── sqlite.go        # SQLite持久化（modernc纯Go实现）
│   ├── models/              # 数据模型
│   │   ├── request.go       # 请求/响应/项目模型（20+字段）
│   │   ├── intercept_rule.go    # 拦截规则（模式/方法/内容类型/主机名）
│   │   ├── intercept_types.go   # 拦截类型（ModifiedRequest/ModifiedResponse等）
│   │   └── replay.go         # 重放记录/会话模型
│   └── utils/               # 工具函数
│       ├── logger/          # 结构化日志系统
│       ├── response/        # 响应格式化工具
│       ├── serialization/   # JSON序列化工具
│       └── validation/      # 数据校验工具
│
├── frontend/                # Vue3前端
│   ├── src/
│   │   ├── App.vue          # 应用根组件
│   │   ├── main.ts          # 前端入口
│   │   ├── views/           # 页面视图 (MainView)
│   │   ├── router/          # 路由配置（hash模式）
│   │   ├── stores/          # Pinia状态管理
│   │   │   ├── useRequestsStore.ts  # 主请求状态Store
│   │   │   ├── useUIStore.ts        # UI状态Store
│   │   │   └── requests.ts          # 历史兼容请求管理
│   │   ├── components/      # 组件库
│   │   │   ├── layout/      # 布局组件（五区域/侧边栏/分割器/重放布局）
│   │   │   ├── panels/      # 面板组件（工具栏/拦截/内容/状态等）
│   │   │   ├── intercept/   # 拦截组件（编辑器/规则/搜索/修改弹窗）
│   │   │   ├── repeater/    # 重放组件（请求列表/历史/控制面板/HTTP查看）
│   │   │   ├── request-list/# 请求列表组件（表格/过滤/右键菜单/列配置）
│   │   │   ├── common/      # 通用组件（确认框/颜色标记/JSON查看/Diff等）
│   │   │   ├── modules/     # 功能模块（代理/重放/设置模块）
│   │   │   ├── dynamic/     # 动态组件（注册表/动态渲染）
│   │   │   ├── settings/    # 设置组件（代理/证书/UI/性能/安全）
│   │   │   ├── ui/          # UI基础组件库（basic/display/feedback/form/navigation）
│   │   │   ├── status/      # 状态组件
│   │   │   └── views/       # 视图组件
│   │   ├── composables/     # Vue组合式函数
│   │   │   ├── useHttpViewer.ts       # HTTP报文查看
│   │   │   ├── useRequestFiltering.ts # 请求过滤
│   │   │   ├── useRequestSelection.ts # 请求选择
│   │   │   ├── useDynamicComponents.ts # 动态组件
│   │   │   ├── useScaleControl.ts     # 缩放控制
│   │   │   ├── useToast.ts            # 消息提示
│   │   │   └── useConfirmDialog.ts    # 确认对话框
│   │   ├── services/        # 服务层
│   │   │   ├── api.ts       # API统一入口
│   │   │   ├── wailsApi.ts  # Wails API封装（Go方法绑定+事件系统）
│   │   │   └── api/         # 通信适配器层
│   │   │       ├── communicationAdapter.ts  # 适配器接口定义
│   │   │       ├── communicationFactory.ts   # 适配器工厂
│   │   │       ├── wailsAdapter.ts           # Wails适配器
│   │   │       ├── vue3IPCAdapter.ts         # Vue3 IPC适配器（开发模式）
│   │   │       ├── electronIPCAdapter.ts     # Electron适配器（兼容模式）
│   │   │       ├── environmentDetector.ts    # 环境检测
│   │   │       └── ipcManager.ts            # IPC连接管理
│   │   ├── types/           # TypeScript类型定义
│   │   │   ├── api.ts       # API类型（RequestItem/HttpTransaction）
│   │   │   ├── ui.ts        # UI类型（FilterConfig/PanelState）
│   │   │   ├── common.ts    # 通用类型（SelectionState/PaginationState）
│   │   │   └── index.ts     # 统一导出
│   │   └── utils/           # 工具函数
│   │       ├── iconUtils.ts          # 图标工具（RemixIcon管理）
│   │       ├── httpRawFormatter.ts   # HTTP原始报文格式化
│   │       ├── httpMessageFormatter.ts # HTTP消息格式化
│   │       ├── encoding.ts           # 编码工具（Base64/URL/HTML编码）
│   │       ├── request-utils.ts      # 请求工具（URL格式化/cURL生成）
│   │       ├── filterConfigs.ts      # 过滤配置
│   │       ├── fontUtils.ts          # 字体工具
│   │       ├── stringUtils.ts        # 字符串工具
│   │       ├── debugIPC.ts           # IPC调试工具
│   │       └── logger/               # 前端日志系统
│   ├── wailsjs/             # Wails自动生成的JS绑定
│   │   ├── go/              # Go方法绑定
│   │   └── runtime/         # Wails运行时
│   └── vite.config.ts       # Vite配置
│
├── migrations/              # 数据库迁移脚本
├── certs/                   # CA证书目录
├── data/                    # SQLite数据库目录
├── docs/                    # 项目文档
│   ├── requirements/        # 功能需求文档
│   └── img/                 # 设计稿/截图
└── tests/                   # 测试套件
    └── proxy_tests/         # Python代理测试
```

## 架构设计

### 通信架构

项目采用 **适配器模式** 实现多环境通信：

```
┌─────────────────┐     ┌──────────────────────┐     ┌─────────────┐
│   Vue3 前端      │────▶│  CommunicationFactory │────▶│  Go 后端     │
│   (Pinia Store) │     │  (适配器工厂)          │     │  (App绑定)   │
└─────────────────┘     └──────────────────────┘     └─────────────┘
                              │
                    ┌─────────┼──────────┐
                    ▼         ▼          ▼
              WailsAdapter  ElectronIPC  Vue3IPC
              (生产✅)      (兼容⚠️)     (开发⚠️)
```

- **WailsAdapter** - 生产环境，通过Wails运行时直接调用Go方法 + EventsOn/EventsEmit事件系统
- **ElectronIPCAdapter** - Electron环境兼容（历史遗留，不再主用）
- **Vue3IPCAdapter** - 开发环境兼容（Unix Domain Socket，不再主用）

### Wails绑定方法

Go后端通过 `App` 结构体的方法绑定暴露给前端：

**代理控制**: StartProxy, StopProxy, GetProxyStatus, RestartProxy
**请求管理**: GetRequests, GetRequest, DeleteRequest, ClearRequests, GetRequestCount
**拦截控制**: EnableIntercept, DisableIntercept, GetInterceptStatus, ForwardInterceptedRequest, DropInterceptedRequest, ModifyInterceptedRequest, GetInterceptQueue
**重放功能**: ReplayRequest, GetReplayHistory
**文件操作**: OpenFileDialog, SaveFileDialog
**系统信息**: GetSystemInfo, GetAppVersion, GetStatistics, OpenDevTools

### 事件系统

Go后端通过 `runtime.EventsEmit()` 向前端推送实时事件：
- `request:captured` - 新请求捕获
- `response:captured` - 响应捕获
- `proxy:statusChanged` - 代理状态变化
- `intercept:statusChanged` - 拦截状态变化
- `intercept:queueUpdated` - 拦截队列更新

前端通过 `EventsOn()` 订阅事件，经 wailsApi 转发到 Pinia Store，实时更新UI。

### 数据流

```
1. 客户端请求 → MITM代理(:8888) → 目标服务器
2. 请求/响应数据 → RequestInterceptor → SQLite存储
3. 存储事件 → Wails EventsEmit → 前端 EventsOn → wailsApi → Pinia Store → UI更新
4. 拦截请求 → interceptQueue → Wails绑定方法 → 用户操作(Forward/Drop/Modify) → 继续或丢弃
```

## 开发规范

- **图标**: 所有前端组件必须使用 `@remixicon/vue`（唯一允许的图标库），禁止FontAwesome/Material Icons等
- **类型**: 前端使用TypeScript，`RequestItem` 类型必须从 `./types` 重新导出，不从其他路径导入
- **构建**: 必须使用 `wails build`，不可使用 `go build`
- **包管理**: 前端使用 `pnpm`，不要使用 yarn 或 npm
- **端口**: 代理服务统一使用端口 8888
- **路径别名**: `@` → `src/`，`@wails` → `wailsjs/`（需与vite.config.ts同步）
- **通信**: 前端必须通过 CommunicationAdapter 接口与后端通信，不直接调用API
- **状态管理**: 前端状态管理通过 Pinia stores（useRequestsStore + useUIStore）
- **日志**: Go后端使用结构化日志 (`internal/utils/logger`)，前端使用 `utils/logger/`
- **错误处理**: TypeScript catch块中 error 类型为 unknown，需类型安全访问

## 证书信任

首次使用HTTPS代理功能时，需要将 `certs/ca.crt` 根证书安装到系统信任存储。推荐方式（Burp 同款）：

1. 启动代理（端口 8888），将浏览器配置为走 `127.0.0.1:8888`；
2. 浏览器访问 `http://goditing/` 即可下载 CA 证书（魔法域名，仅支持 http://）；若无法打开，直接访问 `http://127.0.0.1:8888/` 点击页面中的下载按钮；
3. 或在应用的「设置 → 证书管理」页一键**安装到系统信任存储**（Linux 会弹出系统授权框）。

> **Linux 注意**：双击 `.crt` 只会打开证书查看器，其「导入」按钮不会写入系统信任存储（这是桌面环境的限制，与证书格式无关）。请使用应用内的一键安装，或手动执行下方命令。

手动安装备选：直接取 `certs/ca.crt` 按平台安装——

- **Windows**: 双击 `ca.crt` → 安装证书 → 受信任的根证书颁发机构
- **macOS**: 双击 `ca.crt` → 添加到钥匙串 → 设置为始终信任
- **Linux**: `sudo cp certs/ca.crt /usr/local/share/ca-certificates/goditing.crt && sudo update-ca-certificates`

注意：Firefox 不走系统证书库，需在浏览器「设置 → 隐私与安全 → 证书」中手动导入。

## 许可证

本项目仅供学习和研究使用。

## 常见问题

### Wails构建失败
确保使用 `wails build` 而非 `go build`。Wails会将前端资源嵌入到Go二进制文件中。

### Linux启动崩溃（SA_ONSTACK fatal）
若遇到 `fatal error: non-Go code set up signal handler without SA_ONSTACK flag`，这是 WebKitGTK 的 JavaScriptCore 安装信号处理器与 Go runtime 冲突的上游问题。仓库根目录的 `signal_linux.go` 会在运行时自动修复，请确认使用 `wails build` 构建且未排除该文件。

### 前端资源加载失败
Vite配置中 `base: './'` 确保Wails能正确加载资源。不要改为 `/`。

### HTTPS代理无法工作
首次使用需将 `certs/ca.crt` 安装到系统信任存储。

### TypeScript类型错误
`RequestItem` 必须从 `@/types` 导入，不要从其他路径导入。
