# 转交文档：sqlmapWebUIDDClient 插件功能对齐升级

> 日期：2026-11-17 ｜ 转交对象：后续接手的 AI 编程代理 / 开发者
> 前置阅读：插件仓库 `/home/wgh/dev/vue_dev/sqlmapWebUIDDClient` 的 `AGENTS.md`、本文档
> 本文档自包含：不需要读之前任何会话记录即可开工。

> **2026-11-18 更新（三仓拆分完成，本文 §1/§3/§4 保留为历史基线）**
>
> - 插件已**移出本仓库**，不再作为 git 子模块：仓库 `GitHubNull/sqlmapWebUIDDClient`，
>   本地联调路径 `/home/wgh/dev/vue_dev/sqlmapWebUIDDClient`；叮咚通过插件页导入其
>   `plugin.yaml` 使用。本仓库不再跟踪该插件（`.gitmodules` 仅剩 `src/mobile`、`tools/perf-shop`）。
> - 宿主已升级：多文件 Go（manifest `files`）、`ui.mode: static` loopback 静态 UI、
>   多 `sendTarget` 右键动作、桥 `copyText`/`saveFile`、插件配置上限 256 KiB。
> - 公共 UI 组件库独立为 `GitHubNull/dingdong-ui`（`@dingdong/ui` 0.1.0，本地
>   `/home/wgh/dev/vue_dev/dingdong-ui`，尚未 npm 发布；插件用 vendored tarball）。
>   主应用切换未完成（见 `doc/开发/UI组件库.md` §6）。
> - 插件 T1–T9 已完成：218 参数体系、7 页 Vue UI、7 个右键动作、query/form/Cookie/
>   Header/JSON 注入点标记、会话 Header 与 Header 规则、本地终端执行与标题规则、
>   二进制/去重全量对齐、活动导出与报文查看器；版本 0.3.0，分支 `feat/vue-ui-parity`。
> - 宿主分支 `feat/plugin-host-upgrade`；插件与 UI 仓的推送/合并/tag、npm 发布均待用户确认。

## 1. 背景与硬性要求（用户原话级约束，不得打折）

1. 插件是叮咚（本仓库）的官方 SQLMap 插件，已作为**独立 git 子模块**挂载于
   `plugins/sqlmapWebUIDDClient/`（远程 `GitHubNull/sqlmapWebUIDDClient`，私有）。
2. **功能对齐基线**：参考用户开源项目 `tmp/reference/sqlmapWebUI`（只读，禁止改动）
   中 Burp Suite 插件的**全部业务功能**——即
   `tmp/reference/sqlmapWebUI/src/burpEx/`（以 **montoya-api** 版为准，legacy-api 业务相同）。
   **功能只能比它更丰富，不能比它少；至少完全实现其全部功能，禁止简化实现。**
3. **前端技术栈**：插件前端（`ui/`）必须迁移为与主仓库一致的 UI 技术栈
   （Vue 3 + TypeScript + Vite + Tailwind，见主仓库 `AGENTS.md` §2），
   编译打包后**不做混淆**，产物静态文件作为插件 UI bundle 提交。
4. 子模块工作流：功能开发全部发生在子模块仓库内；完成 → 子模块 commit+push →
   父仓库更新子模块指针并提交。不要把插件功能代码写进父仓库 `src/`。
5. 参考仓库 `tmp/reference/sqlmapWebUI` 是只读参考 + 测试服务来源（后端 8775、
   VulnShop 靶场 9527 都从它启动），禁止向其提交或修改。

## 2. 参考基准：burpEx 功能 → 参考文件映射（montoya-api）

基路径：`tmp/reference/sqlmapWebUI/src/burpEx/montoya-api/src/main/java/com/sqlmapwebui/burp/`

| 功能域 | 参考实现 | 要点 |
|---|---|---|
| 右键菜单 7 项 | `core/SqlmapContextMenuProvider.java` | ①Send to SQLMap WebUI（当前配置直发）②标记注入点并扫描 `*` ③Send to SQLMap WebUI (配置扫描)... ④提交会话Header ⑤提交Header规则（④⑤仅单选时）⑥复制SQLMap命令 ⑦执行SQLMap扫描（本地终端）；多选标题带 `[n/m 可扫描]` 统计 |
| 发送 payload | `api/PayloadBuilder.java`、`api/SqlmapApiClient.java` | 原始报文 → `{scanUrl,host,method,headers[],body,options}` → `POST /api/burpsuite/admin/task/add` |
| 请求过滤 | `service/BinaryContentDetector.java` | Content-Type 白/黑名单 + multipart 深检 + 魔数/NUL/不可打印>10% |
| 请求去重 | `service/RequestDeduplicator.java` | 指纹=协议\|方法\|host\|端口\|path\|排序query\|规范化body 的 MD5；仅批量>1 且开关开启 |
| 注入点标记 | `ui/dialog/InjectionPointDialog.java`、`ui/dialog/BatchInjectionMarkDialog.java` | 可编辑原始报文插 `*`，支持 URL/Cookie/JSON 任意位置；批量标记对话框 |
| 215 个 sqlmap 参数 | `config/ScanConfig.java`、`config/ParamMeta.java` | 字段名对应后端 `optiondict.py`（驼峰）；`toOptionsMap()` 只输出非默认值 + 合并 extraOptions；`toCommandLineString()` 生成命令行 |
| 配置解析 | `config/ScanConfigParser.java`、`config/ParseResult.java` | 解析命令行格式的参数串为配置 |
| 常用配置 CRUD | `config/PresetConfig.java`、`ui/panel/PresetConfigPanel.java`、`ui/dialog/PresetConfigDialog.java` | 结构化 CRUD（Burp 用 SQLite；我们存插件 config） |
| 历史配置 | `ui/panel/HistoryConfigPanel.java` | 后端 scanPreset 历史，只读 + 套用 |
| 引导式参数编辑器 | `ui/panel/GuidedParamEditor.java`、`ui/dialog/GuidedParamEditorDialog.java` | 215 参数可视化分类编辑、参数预览、RESTAPI 限制参数置灰（sqlShell/wizard）、危险参数警告标识（🚫 osCmd/osPwn/osSmb/osBof/regRead/regAdd/regDel；⚠️ osShell/privEsc/fileRead/fileWrite/fileDest） |
| 高级配置对话框 | `ui/dialog/AdvancedScanConfigDialog.java`、`ui/dialog/ConfigSelectionDialog.java`、`ui/dialog/CommandPreviewDialog.java` | 发送前选 默认/常用/历史 配置 + 命令预览 |
| 会话 Header / Header 规则 | `ui/dialog/SessionHeaderDialog.java`、`ui/dialog/HeaderRuleDialog.java`、`model/HeaderConstants.java` | 提交到后端（`POST /api/commonApi/header/session-headers`、`/api/commonApi/header/persistent-header-rules`），**实际生效在后端**（Task.apply_header_rules + scope_matcher）；规则含作用域（协议/host 通配/端口多值/path 通配/正则）、优先级 0-100、替换策略（REPLACE/APPEND/PREPEND 等）、会话 TTL |
| 本地直接执行 sqlmap | `util/SqlCommandBuilder.java`、`util/CommandExecutor.java`、`config/CommandExecConfig.java` | 写 `-r` 临时请求文件 → 组装命令 → 生成带标题的终端脚本（CMD `title`/PowerShell RawUI/bash `printf '\033]0;'`）→ 按终端类型（AUTO/CMD/PowerShell/GNOME/xterm/Terminal.app/iTerm）执行，批量时标题加序号 |
| 终端标题规则 | `util/TitleExtractor.java`、`model/Title{Config,Rule,SourceType}.java`、`ui/panel/TitleRulesPanel.java`、`ui/dialog/TitleRule{Edit,Test}Dialog.java` | 多规则按优先级匹配，来源类型 URL_PATH/URL_PATH_SUB/FIXED/REGEX/JSON_PATH/XPATH/FORM_FIELD，失败回退 fallback，净化 + 截断 50 字符 |
| 配置导入导出 | `config/ConfigImportExportHelper.java` | 插件配置整体导出/导入 |
| 报文查看 | `ui/dialog/HtmlMessageDialog.java` | 高级配置对话框内的原始报文查看 |
| UI Tab 结构 | `ui/tab/SqlmapUITab.java` + `ui/panel/*` | 服务器配置/默认配置/常用配置/历史配置/命令行执行配置（含 DirectExecute + TitleRules）/活动日志 |
| 辅助工具 | `api/HttpRequestUtils.java`（UTF-8）、`ui/component/*` | 行号、日志工具、JSON 工具 |

后端契约（已核实）见子模块 `AGENTS.md` §4；注意 options 键名为 optiondict **驼峰**、
`task/delete` 是 **query 参数**、鉴权本机免 token / 远程 `?token=`。

## 3. 核实现状（截至 2026-11-17，全部已验收）

子模块 `plugins/sqlmapWebUIDDClient/`（v0.1.0，父仓库指针 `9479044`）：

**已实现**（Go 插件 + 原生 JS UI）：

| 功能 | 状态 | 说明 |
|---|---|---|
| 发送到插件（叮咚核心） | ✅ | 父仓库新命令 `send_request_to_plugin`：HTTP 历史/流量日志右键动态枚举插件，请求完整快照（bodyBase64）→ 插件 action；批量前端逐条 + toast 汇总 |
| submitTask | ✅ | request 快照（右键）/ rawRequest（UI 粘贴）双路径；options 缺省回填 level/risk |
| 二进制过滤 | ✅ | Content-Type 黑名单 + NUL + 不可打印>10%（简化版，无 multipart 深检/魔数） |
| 去重 | ✅ | 指纹同 Burp；容量 1024；配置开关 + force |
| 注入点标记 | ⚠️ 部分 | query + form-urlencoded body；**无 Cookie/JSON/批量标记对话框** |
| 任务管理 | ✅ | taskList/taskLogs/taskErrors/taskDetail/stop/kill/delete（超 Burp：Burp 插件不做任务监控，我们插件 UI 直接轮询后端） |
| testConnection / presetList / buildCommand / activityLog | ✅ | 对应 Burp 连接测试/历史配置（只读）/复制SQLMap命令/活动日志 |
| 默认配置 | ⚠️ 部分 | 仅 level/risk/technique/dbms/extraOptions；**未覆盖 215 参数** |
| 常用配置 | ⚠️ 部分 | JSON textarea 存插件 config；**无结构化 CRUD** |
| UI 五 Tab | ✅ | 任务/提交扫描/配置/服务器/活动日志（原生 JS） |

**验收证据**：VulnShop 端到端——右键发送 → 8775 建任务 → sqlmap 引擎真实判定
`JSON username` boolean-blind + time-based + UNION 注入（DBMS SQLite）；
`scanUrl` 带 `keyword=phone*` 证明注入点标记全链路生效；去重/二进制拒绝/不可达报错/stop/delete 均实测。

## 4. 待办任务清单（按此顺序执行，逐项验收）

### T1（P0）扫描配置体系对齐 215 参数
- 新增 `config.ts` 参数元数据（移植 `ParamMeta.java` + `ScanConfig.java` 全部字段名，对照
  参考仓库 `src/backEnd/utils/optiondict.py` 核对驼峰键名）；默认配置 UI 从 5 个字段扩到
  分类齐全的完整表单。
- `toOptionsMap` 语义：只输出非默认值；`extraOptions` 合并保留。
- **验收**：常用配置保存 level=5/risk=3/threads=4/tamper 等混合参数 → 发送 → 8775
  `getTaskScanOptionsByTaskId` 能看到全部键值；引导式编辑器（见 T2）字段与 optiondict 一致。

### T2（P0）引导式参数编辑器 + 高级配置对话框
- 移植 `GuidedParamEditor`（分类面板、危险参数 🚫/⚠️ 警告、RESTAPI 限制参数置灰：sqlShell/wizard）
  与 `AdvancedScanConfigDialog`（发送前选 默认/常用/历史 配置 + `CommandPreviewDialog` 命令预览）。
- 落点：插件 UI「提交扫描」页新增「高级配置」入口（Vue 组件化后实现）。
- **验收**：右键/提交扫描均可选配置发送；预览命令与实际 options 一致。

### T3（P0）注入点标记全量对齐
- Cookie/JSON/任意 Header 值的手写 `*` 保留；补「批量标记对话框」（`BatchInjectionMarkDialog`）：
  解析报文全部参数位（URL/Cookie/JSON 键）多选标记；发送带 `markParams` 扩展（query/form 之外
  新增 JSON path、cookie 名；Go 侧 `markInjectionPoints` 需相应扩展，注意不破坏其余字节）。
- **验收**：对 VulnShop `POST /api/coupon/query`（Base64 加密参数场景）能标记 JSON 内字段并扫描。

### T4（P0）会话 Header / Header 规则
- 右键菜单（单选）加「提交会话Header」「提交Header规则」；对话框对齐
  `SessionHeaderDialog`/`HeaderRuleDialog`（作用域四元组+正则、优先级 0-100、替换策略、TTL）。
- Go 插件新增 2 个 action：`submitSessionHeaders` / `submitHeaderRules`（透传后端 commonApi）。
- **验收**：提交的规则能在 sqlmapWebUI Web 端「Header 规则管理」页看到；带规则发送的请求
  经 8775 日志确认 header 已被应用。

### T5（P1）本地直接执行 sqlmap 模式
- 移植 `SqlCommandBuilder`（`-r` 临时文件 + 命令组装）与 `CommandExecutor`（终端类型
  AUTO/CMD/PowerShell/GNOME-Terminal/xterm/Terminal.app/iTerm；.sh/.bat/.ps1 带标题脚本）。
- 插件是 Go 子进程可直接 spawn；新增 action `executeLocal`（复用 `buildCommand` 生成命令）。
- 注意：这是**本地执行模式**，与「连接后端」并列，不替代。
- **验收**：Linux GNOME 终端弹出带标题窗口执行 sqlmap；标题符合规则（见 T6）。

### T6（P1）终端标题规则体系
- 移植 `TitleExtractor` + `TitleRulesPanel` + 编辑/测试对话框（来源类型 6 种、优先级、fallback、截断 50）。
- **验收**：URL_PATH 规则对 `/api/user/login` 生成标题包含路径段；TitleTestDialog 可试测。

### T7（P1）配置导入导出 + 常用配置结构化 CRUD
- 常用配置从 JSON textarea 升级为表格 CRUD（对应 `PresetConfigPanel`）；配置整体导入导出
  （`ConfigImportExportHelper` 语义）。

### T8（P0，最先做）前端技术栈迁移
- `ui/` 重建为 Vue 3 + TypeScript + Vite + Tailwind 子项目（pnpm；依赖与主仓库同版本档，
  见主仓库 `src/frontend/package.json`），**构建产物不做混淆**，输出到子模块 `ui/`
  （dist 的 html/css/js → 插件 bundle）。建议布局：
  `ui-src/{package.json,vite.config.ts,src/{main.ts,App.vue,views/*,bridge.ts}}`，
  `vite build` 产物拷贝至 `ui/`（提交产物到 git，因为叮咚导入读的是静态 ui/ 目录）。
- 桥接不变：sandbox iframe + `window.dingdong`；**启动必须等 `dingdong-ready` 或
  `window.dingdong.__ready`**（handshake 前调用会被父页丢弃——已踩坑）。
- 约束：UI 单文件 ≤256 KiB、总量 ≤1 MiB、源码片段 ≤128 KiB（Go 不变）；Vite 关闭压缩混淆
  可用 `build.minify: false`（同时注意产物体积上限）；无外部 CDN 资源。
- **验收**：`pnpm build` 产物经叮咚工作区渲染全部 Tab 功能不回归（对照 §3 验收证据重跑）。

### T9（P2）细节对齐
- 右键多选 `[n/m 可扫描]` 统计（前端 toast/菜单提示）；活动日志导出；报文查看器（`HtmlMessageDialog` 语义）；
  BinaryContentDetector 的 multipart 深检与魔数检测补全。

## 5. 环境与验收配方

```bash
# 参考仓库服务（只读使用）
cd tmp/reference/sqlmapWebUI/src/backEnd && uv run python main.py          # 8775
cd tmp/reference/sqlmapWebUI/src/vulnTestServer && python server.py        # 9527 仅本机

# 叮咚 dev（代理 8899 + 调试桥 1421）
DINGDONG_WEB_DEBUG=1 DINGDONG_AUTOSTART_PROXY=1 DINGDONG_PROXY_PORT=8899 make dev

# 调试桥调用（token 每次重启会变）
TOKEN=$(curl -s http://127.0.0.1:1420/__dingdong_debug__/config | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
curl -s -X POST http://127.0.0.1:1421/invoke -H "Authorization: Bearer $TOKEN" \
  -H "Origin: http://127.0.0.1:1420" -H "Content-Type: application/json" \
  -d '{"name":"call_plugin_action","args":{"id":"<pluginId>","action":"testConnection"}}'
```

- 插件编译验证（main.go 是宿主拼接片段，不能独立 go build）：渲染脚本见子模块 `AGENTS.md` §5。
- UI 验收：隔离 Chrome（chrome-devtools MCP 自带隔离实例）开 `http://127.0.0.1:1420`；
  sandbox iframe 父页读不到 DOM，用 a11y snapshot 遍历/点击 + 截图验收。
- 测试靶点：VulnShop `POST /api/user/login`（需 `{"ignoreCode":"401"}`）、
  `GET /api/products/search?keyword=`（query 注入）、`POST /api/coupon/query`（Base64 加密参数）。

## 6. 环境坑与禁区（全部实测踩过）

| # | 坑/禁区 | 正确做法 |
|---|---|---|
| 1 | 插件导入即**复制**到 `config/plugins/<id>/`；`reload_plugin` 不更新源码 | 改源码后必须 remove_plugin + add_plugin 重导 |
| 2 | `task/delete` 是 **query 参数**（body 会 422 string_too_short）；stop/kill 才是 body `{"taskid"}` | 已在 Go 侧处理，别"顺手统一" |
| 3 | options 键名是 optiondict **驼峰**（`ignoreCode`），不是 `--ignore-code` | 与 optiondict.py 核对 |
| 4 | action 5s 硬预算 + 连续失败 5 次熔断 | 禁止长轮询/后台 goroutine；HTTP 超时 ≤4s；轮询由 UI 驱动 |
| 5 | UI iframe handshake 前发调用会静默丢弃 | 等 `dingdong-ready` / `__ready`（pluginBridge.ts 已暴露标志） |
| 6 | 后端响应外层是 `{code,success,message,data}`（`message` 不是 `msg`） | Go 侧 backendResponse 已对齐 |
| 7 | 参考仓库 `tmp/reference/sqlmapWebUI` 只读 | 只启动服务/读代码；改功能在子模块做 |
| 8 | 父仓库 master 直推；严禁 force push；用户可能有在途未提交改动 | 提交只暂存本任务文件（上次按清单暂存，见父仓库 commit d1460ad 的文件列表） |
| 9 | 子模块指针更新流程 | 子模块 commit+push → 父仓库 `git add plugins/sqlmapWebUIDDClient` → commit → push |
| 10 | 插件 UI 体积上限 256 KiB/文件、1 MiB 总量 | Vue 产物超限就拆 chunk / 关 sourcemap / 精简依赖 |
| 11 | `make verify` 是父仓库门禁（行数/测试/lint），子模块不在扫描范围 | 子模块自身质量靠 go vet + 产物构建 + E2E |
| 12 | dev 窗口/调试桥 token 每次重启都变 | 先取 `1420/__dingdong_debug__/config` 再调桥 |
| 13 | VulnShop 登录接口 401 干扰 sqlmap | `{"ignoreCode":"401"}`；相关验收用例必须带 |

## 7. 相关文档

- 子模块：`plugins/sqlmapWebUIDDClient/{README.md, AGENTS.md, doc/使用教程.md, doc/开发维护.md}`
- 父仓库：`AGENTS.md`（§3 仓库地图、§5 插件机制与 IPC、§8 陷阱）、`doc/ai/插件系统.md`、
  `doc/ai/IPC契约.md`（`send_request_to_plugin` 契约）、`doc/开发/插件开发.md` §6.3（发送到插件 payload 形状）
- 参考仓库：`tmp/reference/sqlmapWebUI/src/burpEx/README.md`、`ARCHITECTURE.md`、
  `src/backEnd/third_lib/sqlmap/lib/core/optiondict.py`（参数键名权威）、
  `doc/SQLMap参数支持进度.md`（215 参数清单）
