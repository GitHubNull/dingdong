# Rust + Tauri 迁移事实源

> **状态：Phase 8 已完成 — 2026-10-26，下一步 Phase 9**
>
> 打包 `.deb` 已在隔离数据目录完成首启导入（179 请求 / 138 响应，CA 指纹与旧证书一致）、
> HTTP/HTTPS 抓包、历史详情/大响应渲染、分页/设置/证书、拦截 forward/drop/modify、重放、
> 代理停止/重启与 300+ 请求性能冒烟。代码规模门禁基线为 0，Rust 测试 26 项通过。
> 旧 Wails/Go 代码仍保留为回退基线，Phase 9 删除前不得再引用为当前实现。
> 任何 agent 或开发者在本仓库工作前，必须先读本文和 `AGENTS.md`。
> 本文是迁移期间唯一的事实源；旧 Wails/Go 文档一律是历史参考，不是当前实现指令。

## 1. 使命

把「叮咚 (Goditing)」桌面抓包工具的后端，从 **Wails v2 + Go** 完整迁移为 **Tauri v2 + Rust**，同时保留 Vue 3 前端和现有产品能力。

验收标准：

1. `pnpm tauri build` 能产出可运行的 Linux 安装包（本次至少 `.deb`）；
2. 代理能正常抓取 HTTP/HTTPS 报文，MITM CA 可复用/安装；
3. 历史列表能正常展示请求与响应报文（headers、正文、状态码、时长、大小）；
4. 性能明显改善，列表/详情/事件不再因全量 body 和全表刷新而卡顿；
5. 现有 26 个后端能力完成移植：代理、历史、证书、拦截、重放、文件对话框、系统信息。

## 2. 迁移期事实优先级

遇到冲突时按以下顺序判断，越靠前越权威：

1. 用户当前的明确指令；
2. 本文 + `AGENTS.md`；
3. 新 Rust/Tauri 代码；
4. 旧 Go/Wails 代码（仅行为参考，不再续写）；
5. 其他历史文档（`docs/requirements/*`、旧的 Wails 架构/路线图说明等）。

> 旧文档中“Wails 是权威实现”“完成度 100%”“Go 后端如何改”等表述，全部属于历史背景，**不得作为当前实现依据**。

## 3. 当前状态与阶段

| 阶段 | 内容 | 状态 |
|---|---|---|
| Phase 0 | Git 基线与 `.gitignore` | 已完成 |
| Phase 1 | 文档先行与使命校准 | 已完成（用户确认） |
| Phase 2 | Tauri 脚手架、打包冒烟、代码规模门禁脚本 | 已完成 |
| Phase 3 | SQLite schema/导入、CA | 已完成（历史列表/详情已验证） |
| Phase 4 | MITM 代理抓包 | 已完成（HTTP/HTTPS、启停/实时事件已验证） |
| Phase 5 | 前端 Tauri 接入、历史正文显示、性能 | 已完成（无 localStorage、分页、事件批处理） |
| Phase 6 | 代码规模门禁治理（拆分超限文件） | 已完成（基线 0；视觉回归并入 Phase 8） |
| Phase 7 | 拦截队列、重放、证书/系统能力 | 已完成（26 项 Rust 测试） |
| Phase 8 | 打包应用 Linux 验收 | 已完成（2026-10-26，见 3.1） |
| Phase 9 | 删除 Go/Wails、文档最终同步 | 待开始 |

### 3.1 Phase 8 验收记录（2026-10-26）

- 使用 `pnpm tauri build --bundles deb` 产物，在 Xephyr 嵌套显示中运行打包二进制。
- 全新 `XDG_DATA_HOME` + `GODITING_LEGACY_DIR` 首启：导入 **179 请求 / 138 响应**；CA SHA-256
  `D1:1C:10:C2:…:BC:57:BF:9B` 与旧 `certs/ca.crt` 完全一致。
- 代理：HTTP 与 HTTPS（curl 复用旧 CA）抓包、POST JSON 请求体、响应状态/时长/大小、
  gzip 文本正文、2.4MB 二进制图片渲染、分页、列配置、证书信息、设置页均正常。
- 拦截：队列事件实时出现；forward 返回上游 200；drop 返回 204；modify 改变 URL 后转发，
  上游响应头/正文完整保留；30s 超时自动放行。
- 重放：代理列表 → 发送到重放器（自动补全详情正文）→ 重放 → 响应面板与历史记录
  （状态码/耗时/时间）正常显示。
- 代理停止后端口立即释放，重启后在原端口恢复抓包。
- 性能：连续 300+ 请求经代理，列表实时更新（响应状态回填）、分页/详情可操作，无卡顿或内存异常。
- 本阶段修复的回归：美化视图对已解压 gzip 文本二次解压失败；“发送到重放器”事件未接布局；
  拦截转发用默认 200 空响应覆盖上游；重放结果被原始响应遮蔽；响应事件早于 50ms 请求批次时丢失；
  `pnpm lint` 误扫 `src-tauri/target` 与旧 `wailsjs`。

**迁移期禁止提前删除旧代码**：旧 Go/Wails 实现是 Phase 8 验收前的回退基线，只能在 Phase 9 删除。

## 4. 目标架构

```
Vue 3 (Vite, 现有 UI)
   │ invoke / listen (@tauri-apps/api)
   ▼
Tauri v2 Rust (frontend/src-tauri)
   ├─ commands：代理/请求/拦截/重放/证书/系统
   ├─ ProxyManager ── hudsucker 0.25 MITM
   │      ├─ 自定义 CertificateAuthority（复用 RSA CA，逐域名新叶证书，DNS/IP SAN）
   │      ├─ CaptureHandler：body 捕获、拦截队列、证书魔法域名
   │      └─ 上游连接池（hudsucker 内置 hyper client）
   ├─ SQLite（rusqlite bundled）
   │      ├─ 单写线程 + 有界队列
   │      ├─ 只读连接执行列表/详情查询
   │      └─ 首次启动从旧 data/certs 导入并规范化时间戳
   └─ events：request:captured / response:captured / proxy:statusChanged /
      intercept:statusChanged / intercept:queueUpdated
```

关键设计约束：

- 列表和事件**不携带 body**；详情按需查询、解压、base64 解码。
- 上游 HTTP/1.1（hudsucker 会强制）；客户端到代理可 HTTP/2。
- 请求 INSERT 完成后再转发/发事件；响应 INSERT 异步完成后再发事件。
- 响应与请求通过 handler 实例内 `pending` 字段关联，而不是全局 URL FIFO。
- 先做引用分析再删死代码；旧 Go 文件在 Phase 9 前冻结。

## 5. 目标仓库布局

```
frontend/src-tauri/          # 迁移后唯一后端入口（Phase 2 创建）
  src/
    main.rs lib.rs state.rs error.rs dto.rs events.rs
    commands/                # Tauri 命令
    db/                      # schema / writer / import / queries / time
    cert/                    # CA authority / info / 平台安装
    proxy/                   # manager / handler / skip / CA
    intercept/               # queue / rules
    replay/                  # replay service
  tests/                     # Rust 集成测试
frontend/src/                # Vue 前端，保留
frontend/src/services/api/tauriApi.ts + tauriAdapter.ts  # 新增
scripts/check-file-length.mjs + limits + baseline       # Phase 2 新增
docs/rust-tauri-migration.md # 本文
```

### 旧实现（冻结，Phase 9 删除）

`main.go`、`app.go`、`cert_service.go`、`cert_install_*.go`、`signal_linux.go`、`internal/`、`go.mod`、`go.sum`、`wails.json`、`frontend/wailsjs/`、`frontend/src/services/wailsApi.ts`、`frontend/src/services/api/wailsAdapter.ts`、旧 IPC 适配器（`electronIPCAdapter`、`vue3IPCAdapter`、`unixSocketClient`、`directIPCClient`、`ipcManager`、`ipcStatusMonitor`、`socketPaths`）。

- **禁止**在以上 Go/Wails 路径新增功能或修 bug；
- 旧代码只用于确认历史行为；
- 最终由 Phase 9 一次性删除，并保留 git 基线。

## 6. 后端契约

### 6.1 命令

Tauri `invoke` 使用 snake_case 命令名；前端 `tauriApi` 负责参数映射。

| 命令 | 说明 |
|---|---|
| `start_proxy(port)` / `stop_proxy` / `get_proxy_status` / `restart_proxy(port)` | 代理控制；真实端口以绑定结果为准 |
| `get_requests(limit, offset)` | 元数据列表，**不含 body** |
| `get_request(id)` | `{request, response?}`，body 为 base64 |
| `delete_request(id)` / `delete_requests(ids)` / `clear_requests` / `get_request_count` | 历史管理 |
| `update_request_metadata(id, note?, color?)` | 备注/颜色 |
| `enable_intercept` / `disable_intercept` / `get_intercept_status` | 拦截开关 |
| `forward_intercepted_request(id)` / `drop_intercepted_request(id)` / `modify_intercepted_request(id, modifications)` / `get_intercept_queue` | 拦截队列 |
| `get_intercept_rules` / `set_intercept_rules` | 规则（保留能力） |
| `replay_request(requestData)` / `get_replay_history(limit, offset)` | 重放 |
| `open_file_dialog` / `save_file_dialog(defaultFilename)` | 文件对话框 |
| `get_ca_certificate_info` / `install_ca_certificate` | 证书 |
| `get_system_info` / `get_app_version` / `get_statistics` / `open_dev_tools` / `open_url(url)` | 系统能力 |

重放返回：

```json
{
  "success": true,
  "record": { "...": "..." },
  "response": { "statusCode": 200, "status": "OK", "headers": {}, "body": "<base64>" },
  "responseTime": 123
}
```

### 6.2 事件

| 事件 | payload |
|---|---|
| `request:captured` | 平铺 Request DTO，body 为空，含 id/sequence_number/data_sequence |
| `response:captured` | 平铺 Response DTO，body 为空，含 request_id |
| `proxy:statusChanged` | `{running, port}` |
| `intercept:statusChanged` | `{enabled}` |
| `intercept:queueUpdated` | `InterceptView[]` |

Tauri `listen` 回调必须解包 `event.payload`；事件名保持冒号形式。

### 6.3 Body 与时间

- 所有跨 IPC 的 body 为**标准 Base64 字符串**；列表/事件不带 body。
- `get_request` 的响应 body 先按 `Content-Encoding`（gzip/deflate/br/zstd）解压再 base64。
- 前端 `decodeResponseBody` 统一处理请求体与响应体：文本转 UTF-8，二进制保持 base64（图片渲染依赖）。
- 新写入时间统一 RFC3339；导入旧库时把 Go `time.Time.String()`（含 `m=+...` 单调时钟）归一化。
- 旧库 `data_sequence` / `date_time` / `status_code` / `response_length` 在导入时回填。

## 7. 数据库与导入

- 最终 schema 由 `frontend/src-tauri/src/db/schema.rs` 维护，**不再执行**旧 `migrations/003`–`007` 的 `ALTER`。
- 启动流程：`CREATE TABLE IF NOT EXISTS` → `PRAGMA table_info` 检查缺列 → 仅对缺列 `ALTER` → 建索引 → 回填。
- 导入条件：目标数据库不存在时，用 `rusqlite::backup` 从旧库复制（正确处理 WAL）；源库只读。
- 同时复制 `certs/ca.crt` 与 `certs/ca.key`（目标已存在则跳过）。
- 路径：Tauri `app_data_dir()`；支持 `GODITING_DATA_DIR` 覆盖；旧数据查找顺序为 `GODITING_LEGACY_DIR`、`./data`、`../data`、`../../data`、可执行文件附近。
- 列表 SQL 不读取 `requests.body` / `responses.body`；详情才查 body。
- 写线程使用 `last_insert_rowid()`，不预分配主键；`next_sequence` 从 `MAX(sequence_number)` 初始化。

## 8. 前端接入

- 新增 `tauriApi.ts`：封装 invoke + listen，统一解包事件 payload，并复用 `convertToRequestItem`；请求/响应 body 都调用 `decodeResponseBody`。
- 新增 `tauriAdapter.ts`：实现 `CommunicationAdapter`，补上 `updateRequestMetadata`、重放历史映射、队列事件。
- 环境检测必须先识别 Tauri（`window.__TAURI_INTERNALS__`），否则会把 Tauri 误判为 browser/vue3-dev。
- `stores/requests.ts`：移除整表 localStorage；修正平铺事件 DTO；事件 50ms 批处理；按 id 去重；初始化幂等。
- 请求列表：使用现有 `GPagination` + `pageSize/currentPage` 真正分页；不要一次渲染 1000 行。
- `GTable` 的 `max-height` 从写死 50vh 改成 prop；`HttpMessageSection` 使用 `\r\n` 拼接，保证美化视图能分割 headers/body。
- 组件不得直接 `invoke`；必须经 `services/api/tauriApi.ts` / adapter / store。
- CSP 需要允许 Tauri IPC；先用 `security.csp: null` + meta CSP 增加 `ipc: http://ipc.localhost`，验证后再收紧。

## 9. 代码规模门禁

用户硬性要求，**不豁免**：

| 类型 | 上限 |
|---|---|
| 全局手写源码 | **≤500 行/文件** |
| Rust `.rs` | ≤400 行；`mod.rs` ≤150；函数建议 ≤100 |
| TypeScript/JS `.ts/.js/.mjs/.cjs` | ≤350 行；函数建议 ≤100 |
| Vue SFC `.vue` | ≤400 行；`<script setup>` ≤200；`<style>` ≤250 |
| CSS | ≤400 行 |
| SQL | ≤300 行 |
| 手写配置 | ≤300 行 |
| Markdown | 建议 ≤500 行（不计入源码硬门禁） |

执行方式：

- `scripts/check-file-length.mjs` + `scripts/file-length-limits.json` 扫描活跃源码；
- `scripts/file-length-baseline.json` 记录现存超限文件，**只减不增**；
- `make check-size` 纳入 `make lint` / `make verify`；
- Phase 6 拆分所有超限活跃文件，**最终验收要求 baseline 为空**；
- 旧 Go 代码冻结，Phase 9 删除；生成文件/锁文件/第三方依赖不计入。

## 10. 阶段与门禁

- **Phase 0**：git 基线；数据/证书未跟踪。
- **Phase 1**：本文 + AGENTS/README/架构/路线图/requirements 历史标记；文档审计；用户确认后才进入 Phase 2。
- **Phase 2**：Tauri 脚手架；`pnpm tauri dev/build --bundles deb`；代码规模门禁脚本落地。
- **Phase 3**：DB schema/导入、CA 信息/安装、旧库 179 条历史可读。
- **Phase 4**：HTTP/HTTPS MITM 抓包、DB 写入、事件、端口冲突/停止测试。
- **Phase 5**：前端 Tauri 接入、历史正文显示、分页、事件批处理；首个功能里程碑。
- **Phase 6**：56 个基线文件（含语言/块超限）拆分/删除，baseline 清零。
- **Phase 7**：拦截 forward/drop/modify、30s 超时、重放、证书安装、系统能力。
- **Phase 8**：`.deb` 打包验收；导入旧库 + curl HTTP/HTTPS + UI 截图 + 性能冒烟。
- **Phase 9**：删除 Go/Wails/旧 IPC；Makefile/AGENTS/README/docs 最终同步；全量门禁复跑。

## 11. 禁止事项

1. 不在 Go/Wails 侧新增或修复功能；旧实现只读。
2. 不把旧 Wails 文档当当前指令；有冲突以本文 + AGENTS.md 为准。
3. 不在组件里直接 `invoke` 或创建第二套通信层。
4. 不使用 npm/yarn；前端只允许 pnpm。
5. 不引入 FontAwesome/Material Icons；图标只用 `@remixicon/vue`。
6. 不手改生成文件/锁文件；Vite `base` 保持 `'./'`。
7. 不以“先跑通”为由跳过代码规模门禁；超限必须拆分。
8. 不在 Phase 8 验收前删除 Go/Wails 基线。
9. 不宣称上游 HTTP/2、WebSocket 抓包等旧版本也不存在的能力。
10. 不把抓包数据、CA 私钥、日志提交进 git。

## 12. 已知缺口 / 本次不做

- WebSocket 抓包（旧版本后端也没有；前端面板保留）；
- 项目管理 CRUD、HAR/`.pproj` 导入导出（旧版本未实现）；
- 批量重放/session 模式（旧版本未绑定 UI）；
- 上游 HTTP/2、流式转发（与旧实现一致，全量缓冲）；
- Windows/macOS 安装包实测（本次仅 Linux 交付；代码按 cfg 实现）。

## 13. 文档索引

| 文件 | 定位 |
|---|---|
| `docs/rust-tauri-migration.md` | 本文，迁移唯一事实源 |
| `AGENTS.md` | 面向所有 AI agent 的权威说明（迁移期版） |
| `README.md` | 面向用户；顶部有迁移公告，旧 Wails 内容标记历史 |
| `docs/ARCHITECTURE_SUMMARY.md` | 目标架构 + 历史 Wails 架构（标记历史） |
| `docs/QUICK_START.md` | 目标命令 + 旧 Wails 快速开始（标记历史） |
| `docs/development-roadmap.md` | 迁移阶段 + 历史路线图（标记历史） |
| `docs/requirements/*` | 历史需求资料，仅行为参考 |

> 本文档在 Phase 1 完成后由用户确认；之后每个 Phase 完成时更新“当前状态与阶段”，Phase 9 标记迁移完成并归档历史说明。
