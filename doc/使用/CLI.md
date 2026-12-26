# CLI 接入（dingdong-cli）

`dingdong-cli` 是叮咚面向 **AI 编程代理与自动化** 的命令行客户端：通过本地或远程 HTTP/WS 控制面连接运行中的叮咚桌面应用，覆盖**全部 217 条 UI/IPC 能力**（代理、抓包历史、拦截、重放、流水线、会话、环境变量、Mock、Scope、日志、插件、网络设置、攻击/并发/权限测试、工程生命周期、UI 设置、证书/防火墙、移动端配对、文件/对话框/长图截图等），方便 AI 在开发联调与生产环境中协助人类完成抓包测试工作。

控制面服务随应用运行：

- **开发构建（debug）默认开启**：仅监听 `127.0.0.1:1421`，本地 `dingdong-cli` 自动发现运行时 token，无需任何配置。
- **生产构建（release）默认关闭**：可在「设置 → 工具 → CLI 接入」显式开启；远程调用必须配置正确的远程访问 token。

## 1. 获取与构建

发布包附带三平台 `dingdong-cli` 产物（Release Assets 中的 `Dingdong-<版本>-cli-*`）。源码构建：

```bash
make cli          # 产物：src/cli/target/release/dingdong-cli
```

将二进制放到 `PATH` 后即可全局使用 `dingdong-cli`。

## 2. 开发环境（默认开启）

```bash
make dev                 # debug 构建，CLI 控制面默认在 127.0.0.1:1421 启动
dingdong-cli doctor      # 自查：端点/token 来源、连通、鉴权、版本
dingdong-cli info        # 版本、系统信息、代理/拦截状态、工程信息
dingdong-cli commands    # 列出全部可用命令与分类
dingdong-cli schema <command>  # 查看单个命令的参数示例
```

- 运行时 bootstrap 文件：`<数据目录>/config/cli.runtime.json`（0600，含本机随机 token，应用退出时清理）；`dingdong-cli` 在未传 `--endpoint` 时自动读取。
- 旧变量 `DINGDONG_WEB_DEBUG=1`、`DINGDONG_WEB_DEBUG_PORT`、`DINGDONG_WEB_DEBUG_CONFIG` 继续兼容（浏览器开发调试桥与 `make ws-e2e` 无需改动）。
- 临时关闭：`DINGDONG_CLI=0 make dev`，或在设置页关闭「启用 CLI 服务」。

## 3. 生产环境开启

1. 启动已安装的叮咚（release 默认不监听 CLI 控制面）。
2. 打开 **设置 → 工具 → CLI 接入**：
   - 打开「启用 CLI 服务」；
   - 本机 AI 代理使用默认 `127.0.0.1:1421` 即可（本地调用自动使用本机运行时 token）；
   - 如需跨机/远程调用，打开「允许远程访问」并将监听地址改为 `0.0.0.0`（或指定网卡 IP），然后点击「生成新 Token」配置至少 16 个字符的远程访问 token（推荐使用内置生成器）；未配置 token 时无法开启远程访问或保存非回环监听地址；
   - 保存后监听立即按新配置重启，页面显示运行状态、监听地址与错误信息。
3. 远程客户端调用：

```bash
dingdong-cli --endpoint http://<叮咚主机IP>:1421 --token <远程访问token> info
# 推荐用环境变量或 token 文件，避免 token 暴露在进程命令行：
DINGDONG_CLI_ENDPOINT=http://<叮咚主机IP>:1421 \
DINGDONG_CLI_TOKEN=<远程访问token> dingdong-cli doctor
```

- 远程调用必须携带正确 token：缺失返回 401，token 错误或未开启远程返回 403；`--endpoint` 显式指向非回环地址时**不会**自动携带本地 bootstrap token。
- 重置 Token 后旧 token 立即失效，已连接的远程事件订阅会断开。
- 跨机访问需在系统防火墙放行所选监听端口，并仅在可信网络中使用。

## 4. 安全建议

- CLI 控制面等同于运行中叮咚的操作权限（完整抓包测试能力，包括写操作）；远程开启时请使用强随机 token 并妥善保管，不要写入日志或提交到仓库。
- 远程调用优先使用环境变量 `DINGDONG_CLI_TOKEN` 或 `--token-file <路径>`；`--token` 会出现在进程命令行中。
- 控制面会拒绝带浏览器 `Origin` 的请求，不下发通配 CORS，不依赖 cookie；不要把控制端口放在反向代理之后（否则回环判定失效）。
- 每次调用会写入审计日志（tracing target `cli_audit`）：命令名、来源（本地/远程 IP）、时间、耗时与成功/失败；不记录参数与 token。可在「日志设置」中查看应用日志。
- 浏览器开发调试桥（Vite 1420 Origin）仍保持原有只读白名单；CLI 通过无 Origin 请求使用完整能力集。
- 设置页的 CLI 配置存于 `<数据目录>/config/cli.yaml`（0600，含远程 token），**不进入设置包**导出/导入。

## 5. 命令速览

全局参数：`--endpoint/-e`、`--token`、`--token-file`、`--pretty`、`--timeout-ms`、`--bootstrap`、`--help`。

| 命令 | 说明 |
|---|---|
| `doctor` | 端点/token 发现与连通、鉴权、版本自检 |
| `info` | 系统、版本、代理/拦截/工程状态 |
| `invoke <command> --args <json\|@file\|->` | 通用调用任意能力命令 |
| `commands [--category <c>]` / `schema [command]` | 能力清单与参数示例（来自服务端 `/capabilities`） |
| `requests list\|get\|stats\|clear\|delete\|filter` | 抓包历史查询/统计/清理/过滤 |
| `proxy status\|start\|stop\|restart\|config` | 代理启停与监听配置 |
| `intercept status\|enable\|disable\|queue\|forward\|drop\|modify\|config` | 拦截开关、队列查看、转发/丢弃/改包 |
| `replay request\|history` | 重放请求与历史 |
| `site map\|requests` | 站点地图 |
| `scope get\|save` | 目标域 Scope |
| `pipeline validate\|test\|run\|trace\|export\|import\|manual` | 流水线校验、试算、注入执行、轨迹、YAML、手动执行 |
| `watch [--event <a,b>] [--max N]` | 订阅 `/events` 实时事件（NDJSON 输出，断线退出码 4）；CLI 接收全部 30 个事件（含 `network:credentialsRequired`、插件、重放流、项目状态等） |

其余能力（session / environment / mock / intruder / hammer / authz / plugins / logs / traffic / websocket / network / proxy_auto / project / settings / cert / mobile 等，共 217 条）可通过 `dingdong-cli invoke <command> --args '<json>'` 调用；先用 `dingdong-cli commands` 或 `schema <command>` 查询参数示例与 `localOnly` 标记。

### 本地专属能力（localOnly）

以下 33 条命令会产生本机副作用或依赖桌面交互，仅本机回环可用（`/capabilities` 中 `localOnly: true`）；
**远程调用一律返回 HTTP 403 `command is local-only and cannot be called remotely`（退出码 3）**：

- 文件/系统：`open_url`、`read_clipboard_text`、`open_file_dialog`、`save_file_dialog`、`pick_directory`、`read_text_file`、`write_binary_file`、`stitch_png_chunks`、`render_text_shot_file`、`render_text_shot_clipboard`
- 系统副作用：`install_ca_certificate`、`ensure_firewall_rule`（仅 Windows 生效）、`mobile_adb_install_ca`、`mobile_pairing_start`、`mobile_pairing_stop`、`regenerate_mobile_nickname`
- 启动窗：`finish_startup_splash`、`get_startup_init_state`、`notify_startup_init_state`
- 设置/工程：`save_ui_settings`、`save_shortcuts`、`open_project`、`create_project`、`save_project`、`save_project_as`、`clear_recent_projects`、`preview_temp_project_name`、`peek_project_file`、`pin_project_configs`
- CLI 自身：`get_cli_settings`、`save_cli_settings`、`generate_cli_token`、`get_cli_token`（保存设置/生成 token 会异步重启监听，调用后稍候重试即可）

示例：

```bash
# 工程管理（本地专属）
dingdong-cli invoke create_project --args '{"input":{"name":"AI 测试工程","description":"","client":"","operator":"","path":"/tmp/ai-demo.ddproj"}}'
dingdong-cli invoke save_project
dingdong-cli invoke save_project_as --args '{"input":{"path":"/tmp/ai-demo-copy.ddproj"}}'
# 长图截图 / 文件读写 / 剪贴板（本地专属）
dingdong-cli invoke render_text_shot_file --args '{"path":"/tmp/shot.png","request":{"text":"GET / HTTP/1.1","width":600}}'
dingdong-cli invoke write_binary_file --args '{"path":"/tmp/demo.bin","data_base64":"aGVsbG8="}'
# 修改 UI 设置 / 快捷键（本地专属）
dingdong-cli invoke save_ui_settings --args '{"settings":{"version":5}}'
# 交互式证书提示：用 watch 接收事件后用 challengeId 应答（CLI 接收全部 30 个事件）
dingdong-cli watch --event network:credentialsRequired --max 1
dingdong-cli invoke respond_network_credentials --args '{"challenge_id":"<challengeId>","reply":{"username":"user","password":"pass","domain":"","domainHostname":""}}'
```

编解码与报文比较是零 IPC 的前端本地工具，未提供 CLI 命令（详见 `doc/ai/CLI能力对账.md`）。

输出与退出码：

- 成功：stdout 输出单个 JSON（默认紧凑，`--pretty` 缩进）；`watch` 输出每行一个 JSON 事件。
- 失败：stderr 输出 `{"ok":false,"error":{"code":"...","message":"..."}}`。
- 退出码：`0` 成功；`1` 服务端或命令错误；`2` 参数/未知命令；`3` 鉴权或远程拒绝；`4` 连接/发现/超时。

### 环境变量

| 变量 | 说明 |
|---|---|
| `DINGDONG_CLI_ENDPOINT` | 控制面端点（覆盖自动发现） |
| `DINGDONG_CLI_TOKEN` | 调用 token（远程必须；本地可覆盖运行时 token） |
| `DINGDONG_CLI_TOKEN_FILE` | 从文件读取 token（去首尾空白） |
| `DINGDONG_CLI_BOOTSTRAP` | 指定运行时 bootstrap 文件路径 |
| `DINGDONG_DATA_DIR` | 应用数据目录（用于定位 `<数据目录>/config/cli.runtime.json`） |
| `DINGDONG_WEB_DEBUG_CONFIG` | 旧版调试桥 bootstrap 文件路径（向后兼容） |

## 6. AI 协助抓包测试工作流示例

```bash
# 1. 确认连接与当前状态
dingdong-cli doctor
dingdong-cli info

# 2. 启动代理并确认监听
dingdong-cli proxy start --port 8888
dingdong-cli proxy status

# 3. 一边监听抓包事件，一边筛选/查询请求
dingdong-cli watch --event request:captured --max 5 &
dingdong-cli requests list --limit 20

# 4. 细看某条请求 / 过滤 / 导出统计
dingdong-cli requests get --id 12
dingdong-cli requests stats

# 5. 拦截并转发/改包（按需）
dingdong-cli intercept enable
dingdong-cli intercept queue
# 修改请求（headers 为完整替换映射；仅传 headers/body/content_type 等字段）
dingdong-cli intercept modify --request-id <id> \
  --modifications '{"headers":{"X-Demo":"cli","Content-Type":"application/json"},"body":"{\"demo\":true}","content_type":"application/json"}'
dingdong-cli intercept forward --request-id <id> --body-decoded '{"demo":true}'

# 6. 重放请求（--data 直接传平铺请求对象：method/url/headers/body/timeout）
dingdong-cli replay request --data '{"method":"POST","url":"http://127.0.0.1:18080/api/orders","headers":{"Content-Type":"application/json"},"body":"{\"product_id\":\"gaming-pad-pro\",\"quantity\":1}"}'
# 注意：`dingdong-cli schema replay_request` 的 argsExample 是给 `invoke replay_request --args` 用的
# （外层带 request_data 包装）；`replay request --data` 不需要该包装。

# 7. 流水线试算 / 手动执行
dingdong-cli pipeline validate --args @graph.json
dingdong-cli pipeline manual --args @manual.json

# 8. 收尾
dingdong-cli proxy stop
```

> 仅对已获授权的测试目标使用本工具。

## 7. 配置与故障排查

`config/cli.yaml` 示例（用户级；0600；不进入设置包）：

```yaml
version: 1
enabled: true            # 省略时：开发构建默认开、生产构建默认关
listenHost: 127.0.0.1    # 远程访问需改为 0.0.0.0 或网卡 IP，并配置 token
listenPort: 1421
remoteEnabled: false
remoteToken: ""          # 远程访问 token（>=16 字符；由设置页生成或手动填写）
```

- 环境变量 `DINGDONG_CLI`（1/0）、`DINGDONG_CLI_HOST`、`DINGDONG_CLI_PORT`、`DINGDONG_CLI_REMOTE`（1/0）、`DINGDONG_CLI_TOKEN` 优先级高于配置文件。
- 连接被拒绝：确认应用已启动、CLI 服务已启用、端口正确且未被占用；`dingdong-cli doctor` 会显示端点与 token 来源。
- 401/403：确认 token 正确且远程访问已开启；远程请求必须无浏览器 `Origin` 且使用 `Bearer` 头。
- 端口占用或监听失败：设置页会显示错误并保留/恢复旧监听；换用空闲端口后重新保存。
- 查看能力与参数：`dingdong-cli commands`、`dingdong-cli schema <command>`。
