# 工程文件与热切换任务移交（2026-11-14）

本文写给后续接手**叮咚项目工程文件、工程切换与相关工作**的 AI 编码代理。它是自包含的
交接记录：当前状态、已完成内容、关键代码路径、验证证据、已知风险和启动清单。仓库事实优先级
仍是 `代码 > AGENTS.md > doc/ai > README.md > doc/开发 > doc/使用`；发现本文与代码不一致时
以代码为准，并修正本文。

## 0. 交接摘要

- 仓库：`/home/wgh/dev/cross_platform_app/rustDingdong`
- 分支：`master`，已与 `origin/master` 同步
- 版本：**1.20.0**（`src/backend/Cargo.toml`、`src/frontend/package.json`、CHANGELOG 一致）
- 提交：`ba03cc2 feat(project): 新增可移植工程文件与热切换进度`
- tag：`v1.20.0`，**annotated tag 已推送到 GitHub**
- 发布工作流：`Release` run `43590674422` **已成功完成**，GitHub Release `v1.20.0` 已发布
  - https://github.com/GitHubNull/dingdong/actions/runs/43590674422
  - https://github.com/GitHubNull/dingdong/releases/tag/v1.20.0
  - 发布资产 11 个：Linux deb/AppImage、Windows setup、macOS dmg、Android apk、iOS ipa、
    PerfShop 靶场 Linux/Windows 包与镜像 digest、docker-compose、SHA256SUMS
- 交接基线 `ba03cc2` 的工作区当时干净；交接后工作区已出现一批**未提交的“最近工程列表”相关
  并行改动**（AGENTS/文档/后端/前端及 `ProjectRecentList.vue` 等新文件），不属于本基线。
  后续代理先 `git status` 区分，不要覆盖或回退这些并行工作
- 本批工作的核心：`.ddproj` 工程文件、项目/用户 YAML 配置分层、打开/新建的进程内热切换、
  工程操作进度遮罩、Repeater 随工程持久化、Intruder 仅内存

## 1. 当前状态快照

### 1.1 发布状态

tag 推送触发了 `.github/workflows/release.yml`，run `43590674422` 已完成并成功发布：

| job | 结果 |
|---|---|
| `guard` | success |
| `desktop-windows` | success |
| `desktop-linux` | success |
| `desktop-macos` | success |
| `android` | success |
| `ios` | success |
| `range-linux` | success |
| `range-windows` | success |
| `range-docker` | success |
| `release` | success |

- GitHub Release：https://github.com/GitHubNull/dingdong/releases/tag/v1.20.0
- 发布时间：2026-11-14T11:59:39Z；`isDraft=false`、`isPrerelease=false`
- 资产：Linux deb/AppImage、Windows setup、macOS dmg、Android apk、iOS ipa、
  PerfShop Linux/Windows 包与镜像 digest、docker-compose、SHA256SUMS

**不要重复触发发布**。需要复核时使用：

```bash
gh run list --repo GitHubNull/dingdong --limit 5
gh run view 43590674422 --repo GitHubNull/dingdong --json status,conclusion,jobs
gh release view v1.20.0 --repo GitHubNull/dingdong --json isDraft,isPrerelease,assets
```

如未来发布失败，先看失败 job 日志；不要在未确认原因前移动/重建 `v1.20.0` tag。发布额度与
既有 Release 背景见 `doc/ai/构建测试与门禁.md` §8。

### 1.2 代码验证状态

最近一次完整门禁（提交前）已通过：

```bash
make verify
# Rust 463 tests；frontend vitest 513 tests（67 spec）；type-check/lint/行数门禁通过
make build
# 产物：src/backend/target/release/bundle/deb/Dingdong_1.20.0_amd64.deb
```

`make build` 的 release 二进制已构建；`make verify` 是提交前证据。后续代理修改后必须重新跑，
不要只引用本记录。

### 1.3 手工验收状态

在隔离 X display（Xephyr `:97` + metacity，使用真实 WebKitGTK 窗口）完成过：

- 打开一个 81 MB `.ddproj`：显示“正在打开工程 / 解压并检查工程数据”，进度约 13% → 26%，
  随后页面刷新为新工程；
- 刷新前后 `1420`（Vite）与 `1421`（调试桥）持续监听，dev 进程 PID 不变；
- 日志没有 `ELIFECYCLE` / `Connection refused`（这是本次修复的目标问题）；
- 另存为显示“正在另存为工程 / 生成数据库快照”等阶段与 5% 起始进度；
- 打开损坏 ZIP 时错误 toast 正常显示，当前工程路径和数据保持不变（失败回滚）；
- 打开后通过调试桥 `get_project_info` 确认 `path` 已切换到目标工程。

**未完成的一次点测**：新建工程的原生“选择保存位置”对话框自动化点选未完整跑完；新建底层
`bootstrap::create_project` + `ProjectService::switch_to` 已有后端测试/编译覆盖，但后续代理
应补一次真实 UI 新建流程验收，见第 6 节。

## 2. 已完成的工作

### 2.1 工程文件格式

- 单文件 `.ddproj`（ZIP + deflate），内部：
  - `project.yaml`：格式/结构版本、项目元数据、文件 SHA-256 清单；
  - `config/scope.yaml`、`config/traffic.yaml`、`config/intercept.yaml`（可选项目级覆盖）；
  - `state/repeater.yaml`；
  - `data/dingdong.db`（SQLite 快照，无 WAL/SHM）。
- formatVersion=1，schemaVersion=1；打开时校验 manifest、路径安全、条目/大小、SHA-256、
  SQLite `quick_check` 与 `PRAGMA user_version`。
- 保存使用 SQLite Backup 快照 + 原子替换 + `.bak`；fs2 独占锁；崩溃工作目录恢复。
- 临时工程默认 `~/.dingdong/projects/`，文件名模板默认 `%Y-%m%d-%H%M%S`，使用宿主机本地时区；
  目录与模板可在工程设置修改并预览。
- 打开/另存为路径会折叠重复的 `.ddproj.ddproj` 后缀
  （`normalize_project_path`，避免原生保存对话框自动追加扩展名导致重复）。

### 2.2 应用配置与插件清单 YAML 化

- 应用自有配置统一 YAML：`proxy.yaml`、`scope.yaml`、`traffic.yaml`、`network.yaml`、
  `plugins.yaml`、`request-filter-scripts.yaml`、`log-settings.yaml`、`log-recording.yaml`。
- 插件清单使用 `plugin.yaml`；旧 `plugin.json` 仅兼容导入/迁移，不删除旧文件。
- 旧 JSON 启动时读取并迁移，原文件保留。工程文件格式变更必须提升 `formatVersion` 并同步文档。

### 2.3 打开/新建热切换

此前打开/新建调用 `app.restart()`，在 `tauri dev` 下退出当前进程会结束 `tauri dev` 和 Vite，
新窗口访问 `localhost:1420` 报 `Connection refused`。现在改为：

1. 前端先 `flushProjectState()`（含 Repeater debounce）；
2. 后端准备/校验目标工程，停止代理与拦截，`intruder.stop_all()`；
3. 保存当前工程（仅 dirty 时）；
4. `Db::switch_to` 切换 SQLite 路径与 writer 连接；
5. `ProjectService::switch_to` 切换工作目录、路径、manifest、文件锁、session 状态；
6. 重新加载项目级 Scope/Traffic/Intercept 配置（缺失继承用户级）；
7. 按切换前状态恢复代理/拦截；
8. 前端 `window.location.reload()`；dev 下 Vite 保持存活，release 下重新加载打包资源。

失败策略：

- DB 切换前失败：恢复代理/拦截，清理新工作目录/锁，当前工程不变；
- DB 切换成功后不再返回可失败错误；配置损坏只回退用户配置并写 warning；
- 新建失败会清理刚创建的工作目录和目标文件；打开失败不会删除目标工程文件。

### 2.4 保存/打开进度

`project:statusChanged` 事件 payload 新增可选字段：

```json
{ "operation": "open", "stage": "extract", "progress": 26 }
```

- 事件总数不变（仍 20 个）；调试桥白名单不新增工程写命令；
- 打开：`prepare` → `extract`（解压字节进度）→ `stopServices` → `saveCurrent` →
  `switchDatabase` → `switchConfig` → `resumeServices` → `done`；
- 保存/另存为：`snapshot` → `hash` → `pack`（打包字节进度）→ `replace` → `done`；
- 前端全局遮罩 `ProjectOperationOverlay.vue`；打开/新建成功刷新，保存/另存为完成 toast。

### 2.5 会话与配置分层

- Repeater 原始请求、重放历史、选中项写入工程 `state/repeater.yaml`，跨机恢复。
- Intruder 目标、攻击记录、payload 集、资源池、设置、列/布局、弹窗视图全部仅内存；
  退出或切换工程（页面刷新）即清空，不写 localStorage/工程。
- 项目级配置切换由 `ScopeStore::switch_project`、`TrafficService::switch_project`、
  `InterceptState::switch_project` 完成；工程没有项目配置时继承用户级。

## 3. 关键代码路径

### 3.1 后端

| 路径 | 职责 |
|---|---|
| `src/backend/src/commands/project.rs` | 工程 IPC、打开/新建热切换编排、配置切换、恢复服务 |
| `src/backend/src/project/format.rs` | manifest、元数据、校验、YAML、formatVersion |
| `src/backend/src/project/archive.rs` / `archive_files.rs` | 打包/解包、SHA-256、大小限制、`.bak` |
| `src/backend/src/project/layout.rs` | 临时目录、模板、本地时区、工作目录、session |
| `src/backend/src/project/open.rs` | 打开准备、备份恢复、DB quick_check、user_version |
| `src/backend/src/project/save.rs` | SQLite 快照、打包、保存阶段进度 |
| `src/backend/src/project/manager.rs` | ProjectService、dirty/epoch、自动保存、状态事件 |
| `src/backend/src/project/manager_save.rs` | 保存/另存为实现与进度 |
| `src/backend/src/project/manager_switch.rs` | 工作目录/路径/manifest/锁/session 热切换 |
| `src/backend/src/db/switch.rs` | DB 路径切换、新库 schema 初始化 |
| `src/backend/src/db/writer/switch.rs` | writer 线程 `Switch` 任务、checkpoint、sequence 重置 |
| `src/backend/src/intercept/rules_store.rs` | 用户/项目拦截规则 YAML |
| `src/backend/src/intercept/queue.rs` | 拦截队列、规则保存、`switch_project` |
| `src/backend/src/scope/store.rs` | 目标域分层与 `switch_project` |
| `src/backend/src/traffic/store.rs` | 流量日志配置分层与 `switch_project` |
| `src/backend/src/utils/config_io.rs` | YAML/旧 JSON 迁移、原子写、权限 |
| `src/backend/src/db/schema.rs` | `SCHEMA_VERSION` / `PRAGMA user_version` |

### 3.2 前端

| 路径 | 职责 |
|---|---|
| `src/frontend/src/stores/project.ts` | 工程 info/settings、事件订阅、operation 进度、flush |
| `src/frontend/src/components/panels/project/useProjectPanel.ts` | 工程面板动作、进度开始/结束、页面刷新 |
| `.../project/ProjectOperationOverlay.vue` | 全局进度遮罩 |
| `src/frontend/src/views/MainView.vue` | 挂载遮罩、工程初始化、Intruder 清理 |
| `src/frontend/src/services/api/projectTypes.ts` | ProjectInfo/ProjectStatusEvent/operation 类型 |
| `src/frontend/src/services/api/projectTauriApi.ts` | invoke/listen 封装 |
| `src/frontend/src/components/panels/ProjectManagementToolbar.vue` | 工程面板 |
| `src/frontend/src/components/status/ProjectStatusDisplay.vue` | 状态栏工程名/临时/保存状态 |

前端分层规则：组件 → store/composable → `ipcApiService` → adapter；不在组件直接 `invoke`。
工程写操作不在浏览器调试桥白名单，调试桥保持只读。

## 4. 验证与复现

### 4.1 自动化

```bash
cd src/backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd src/backend && cargo test
cd src/frontend && pnpm run type-check && pnpm run lint
make check-size
make verify
make build
```

注意：`pnpm run test` 是 watch 模式，不要前台等待；用 `make test` 或 `pnpm exec vitest run`。

### 4.2 真实 dev 窗口

```bash
# 用户真实桌面
DISPLAY=:0 make dev
```

若需要隔离 UI 验收，使用 Xephyr + metacity（不要在用户真实桌面注入合成键鼠）：

```bash
Xephyr :97 -screen 1440x900 -br -noreset
DISPLAY=:97 metacity --replace
# 另开终端，可加隔离数据目录：
DINGDONG_DATA_DIR=/tmp/dingdong-handover-test DINGDONG_WEB_DEBUG=1 \
  DISPLAY=:97 make dev
```

验收点：

1. 打开 `.ddproj` 时遮罩出现且阶段/百分比推进；
2. 页面刷新后新工程生效；
3. `1420`/`1421` 不消失，dev PID 不变；
4. 另存为后的文件可重新打开；
5. 损坏/被锁工程失败后当前工程与代理/拦截状态保持；
6. 切换后 Repeater 来自新工程，Intruder 内存状态清空。

### 4.3 调试桥注意

- Vite 页面 `1420`，调试桥 API `1421`；页面配置接口
  `/__dingdong_debug__/config` 可取 token。
- `invoke` 需要 `Host`、`Origin`、`Authorization: Bearer <token>`。
- 调试桥只支持只读工程命令；`open_project` / `create_project` 不在白名单，必须用桌面窗口操作。
- 调试桥只转发 11 个事件，不转发 `project:statusChanged`。

## 5. 已知限制与风险

1. **新建工程 UI 未完整点测**：原生保存对话框自动化未跑完；后续补一次真实“新建 → 选择路径 →
   创建并切换 → 页面刷新”的验收。底层创建与 `switch_to` 已有测试。
2. **页面刷新是设计行为**：切换工程会刷新前端，Intruder 内存状态因此清空；Repeater 状态从
   工程 `state/repeater.yaml` 恢复，窗口分割等本机偏好仍在 localStorage。
3. **旧 `pending-project.yaml` 仅兼容读取**：新流程不再写入；启动时仍消费旧版本遗留文件。
   `lib.rs` 的 `RESTART_EXIT_CODE` 分支保留为无害兼容，但当前没有 `app.restart()` 调用。
4. **旧工作目录清理失败**：`ProjectService::switch_to` 对旧工作目录删除失败只记录 warning，
   启动恢复逻辑可能再次看到孤儿目录；Windows 上需重点观察文件句柄占用。
5. **日志队列/进行中重放跨切换**：DB 切换是 writer 队列顺序切换；旧项目日志队列尾部或极少数
   在途重放可能在新库出现，属于低概率边界，当前未做额外 barrier。
6. **项目级配置损坏**：切换时回退用户配置并写工程 warning，不阻断切换；不要改成硬失败。
7. **发布工作流已完成**：本批 `v1.20.0` 三平台桌面、Android、iOS 与靶场资产均已成功发布；
   后续若重新发版，先查实际 run/Actions 额度，不要只看本记录。
8. `Cargo.toml` 的 `rust-version = 1.77` 仍是历史字段，实际依赖要求 ≥1.86；不要据此降低工具链。
9. 浏览器调试桥、Wayland 全局快捷键、平台证书安装等限制沿用 `AGENTS.md`，本批未改变。

## 6. 后续代理启动清单

按顺序执行，避免重复探索：

1. `git status`、`git log --oneline -5`、`git tag --points-at HEAD`；
2. 确认 Release 仍为已完成/已发布状态：
   `gh release view v1.20.0 --repo GitHubNull/dingdong --json isDraft,isPrerelease,assets`；
3. 阅读 `AGENTS.md`、`doc/开发/工程文件格式.md`、`doc/使用/工程文件.md`；
4. 若继续工程功能，先跑 `make verify` 建立基线；
5. 若修改代码，按 `AGENTS.md` 变更工作流同步后端/前端/调试桥/文档；
6. UI 变更在真实 WebKitGTK 窗口或隔离 Xephyr 中验收，不只依赖 Chrome；
7. 修改后重新跑 `make verify`；涉及打包再跑 `make build`；
8. 不要移动/重打 `v1.20.0` tag；如发布失败，先报告原因并等用户决定重试策略。

### 候选后续工作（未经用户排期，勿自行大改）

- 补齐“新建工程”真实 UI 端到端验收。
- 工程相关跨平台验证（Windows/macOS 证书、文件锁、路径清理）。
- 已知未实现：工程加密、HAR 导入导出、请求/响应保留策略、批量重放/session。
- 如需继续做项目级能力，优先复用现有 `ProjectService` / `Db::switch_to` /
  `switch_project`，不要新增第二套通信层或重启路径。

## 7. 禁区

- 不要恢复 `app.restart()` 作为工程切换方案；`tauri dev` 下会杀死 Vite。
- 不要绕过 `ProjectFileLock`、SHA-256、`.bak`、DB `quick_check` 或 schema 防降级。
- 不要把工程写命令加入 `web_debug` 白名单。
- 不要在组件内直接 `invoke`；走 `ipcApiService`/adapter。
- 不要用 npm/yarn；只用 pnpm。
- 不要修改用户现有数据目录、旧库、CA；测试用隔离 `DINGDONG_DATA_DIR`。
- 不要把 Intruder 状态重新写入 localStorage 或工程；需求已明确仅内存。
- 不要在用户真实桌面注入合成键鼠；使用隔离 X display/调试桥，或交给用户手测。
- 不要手工解 ZIP 修改 `.ddproj`；manifest 校验和会拒绝。
- 不要删除 `doc/legacy/` 或移动 `doc/` 下目录而不更新 `scripts/file-length-limits.json` 与索引。

## 8. 关键路径与命令速查

| 内容 | 路径/命令 |
|---|---|
| 当前工程工作目录 | `app_data_dir()/projects/work/<uuid>/` |
| 临时工程 | 默认 `~/.dingdong/projects/*.ddproj` |
| 工程用户设置 | `app_data_dir()/config/projects.yaml` |
| 当前工程 SQLite | 工作目录 `data/dingdong.db` |
| 工程 session | 工作目录 `session.yaml` |
| Repeater 状态 | 工作目录 `state/repeater.yaml` |
| 项目配置 | 工作目录 `config/{scope,traffic,intercept}.yaml` |
| 调试桥 token | `http://127.0.0.1:1420/__dingdong_debug__/config` |
| 构建产物 | `src/backend/target/release/bundle/deb/Dingdong_1.20.0_amd64.deb` |

## 9. 交接结论

本批工程文件与热切换功能已完成实现、提交、tag、分支推送与 GitHub Release 发布。
最重要的行为约束是：**打开/新建工程绝不重启应用，只热切换后端状态并刷新前端页面**。任何后续
相关改动都应围绕这条不变式，并保留现有进度事件、回滚策略和工程文件校验。

交接后工作区已经出现未提交的“最近工程列表”并行改动；后续代理应先识别这些改动归属，
不要覆盖、回退或把它们误算进 `v1.20.0` 基线。
