# CLI 与 UI 能力对账

本文件记录「UI 能做到的 CLI 是否都能做、是否逐条实测」的核对结果。事实优先级仍以代码为准；
对账基线为 `web_debug/capabilities/` 注册表与 `lib.rs` 的 `invoke_handler`（共 **217** 条 IPC 命令）。

## 1. 结论

- **能力覆盖**：主仓全部 **217** 条 IPC 命令均已进入 CLI 能力注册表（`GET /capabilities` /
  `dingdong-cli commands` / `schema`），含此前排除的 33 条 UI 级能力（工程生命周期、UI 设置/
  快捷键、文件对话框/剪贴板/读写文件、长图渲染/拼接、证书安装、防火墙、移动端配对/ADB 装 CA/
  改昵称、启动窗、CLI 自身设置）。`web_debug/whitelist.rs` 仅保留给带 Vite Origin 的本机
  浏览器调试桥（132 条只读白名单）。
- **本地全 / 远程限**：新增 33 条标记 `localOnly: true`，仅本机回环可用；远程 token 调用一律
  HTTP 403（`error: command is local-only...`，审计 `error_code=local_only`）。其余 184 条远程可用。
- **逐条实测**：隔离环境真实调用 **217/217** 条命令（含 257 次 invoke；含交互凭据、拦截改包、
  项目切换、GUI 对话框取消、远程拒绝矩阵）。213 条在自动化扫描中退出码 0；3 条原生对话框
  单独实测（弹出后 Esc 取消返回 `""`）；1 条 `ensure_firewall_rule` 在 Linux 返回预期平台
  不支持错误（Windows 专属 UAC 规则，平台限制）。另有 `respond_network_credentials`
  经 `watch` 实时事件 + 本地 401 Basic 目标完成端到端成功验证（curl 返 200 `authorized`）。
- **事件对齐**：CLI `/events` 现在转发全部 **30** 个应用事件（新增插件 3、`request:updated`、
  `network:credentialsRequired`、`network:configChanged`、`replay:streamChunk/End`、
  `project:statusChanged`）；旧浏览器调试桥保持 **21** 个事件子集不变。

## 2. UI 模块 ↔ CLI 能力对照

| UI 模块 / 能力 | 底层 IPC 命令 | CLI 覆盖与实测 |
|---|---|---|
| 代理监听（启停/重启/配置/多监听） | proxy 6 条 | `dingdong-cli proxy ...` / `invoke`；启停/重启/配置读写实测通过 |
| HTTP 历史（列表/详情/统计/删除/清空/元数据/过滤） | requests 8、filter 3 | `requests ...` / `invoke`；抓包后查询/过滤/删除/统计实测通过 |
| 拦截队列（开关/队列/转发/丢弃/改包/规则） | intercept 9 | `intercept ...`；真实挂起→modify 改 headers/body→forward 后目标回显改包内容；drop 验证 curl 被断开 |
| 重放（发送/历史） | replay 2 | `replay request/history`；本地目标重放成功并写入历史 |
| 站点地图 / 流量日志 | sitemap 2、traffic 6 | `site map/requests`、`invoke`；抓包流量与过滤/移除/清空实测通过 |
| WebSocket 历史/帧/统计 | websocket 6 | `invoke`；空态列表/统计/清空实测通过（帧查询返回空态） |
| Mock（配置/脚本测试/脚本文件读取） | mock 4 | `invoke`；Mock Go 脚本试跑、规则保存、经代理返回 201 静态响应实测通过 |
| 目标域 Scope | scope 3 | `scope get/save`、YAML 解析实测通过（非法 URL 返回命令错误） |
| 过滤器 / Go 脚本库 | filter_script 5 | `invoke`；脚本新增/启停/文件加载/删除实测通过 |
| 攻击（Intruder） | intruder 4 | `invoke`；慢速配置下 run→pause→resume→stop 实测通过 |
| 并发测试（Hammer） | hammer 5 | `invoke`；模板/脚本校验/本地慢目标 start→status→stop 实测通过 |
| 权限测试（Authz） | authz 43 | `invoke`；目标/规则/配置/Scope/去重/API 规则/测试信息 CRUD、运行/取消（慢目标）/报告导出、YAML 导入导出、重提取/清理全部实测通过 |
| 会话管理 | session 7 | `invoke`；解析报文、YAML 导入导出、子页签导入导出、diff/apply（真实导入会话 id）实测通过 |
| 环境变量 | environment 3 | `invoke`；YAML 导出/导入/Go 脚本试算实测通过 |
| 流水线 | pipeline 9 | `pipeline ...` / `invoke`；validate/test/compile/inject/trace/export/import/manual（导入手动图并保存后执行）/go_available 实测通过 |
| 代理自动化 | proxy_auto 5 | `invoke`；配置读写/文件读写/规则试算实测通过 |
| 网络设置 | network 8 | `invoke`；四节保存/读取/已见服务器证书（真实 HTTPS 握手后按 id 查询）实测通过；`respond_network_credentials` 见 §4 |
| 日志 | logs 6 | `invoke`；设置保存/录制开关/查询/清空实测通过 |
| 插件 | plugins 16 | `invoke`；真实清单+Go 插件夹具完成添加/启停/优先级/重载/配置/源码/输出/UI/动作/发送请求/被动分析/卸载实测通过 |
| 设置（界面/快捷键/分层/设置包） | settings 9 | `invoke`；UI 与快捷键保存、分层读写、设置包导出再导入实测通过 |
| 工程（信息/设置/状态/生命周期） | project 17 | `invoke`；状态读写；`create_project`→`save_project`→`save_project_as`→`peek`→`open_project`→`pin_project_configs`→`clear_recent_projects` 实测通过 |
| 系统/文件/长图/剪贴板/弹窗 | system 10、render 2 | 全部实测：`open_url`（伪 xdg-open）、剪贴板读取（xclip）、文本/二进制文件读写、PNG 拼接、文本长图文件/剪贴板；三个原生对话框弹出后 Esc 取消返回 `""` |
| 证书 / 防火墙 | cert 2、firewall 2 | CA 信息/安装（伪 certutil+pkexec 验证流程，不触碰真实信任库）；防火墙状态；`ensure_firewall_rule` 在 Linux 返回预期平台错误 |
| 移动端 | mobile 8 | `invoke`；局域网配对 start/status/stop、二维码/CA/局域网地址、改昵称、ADB 装 CA（伪 adb 走通全步骤）实测通过 |
| CLI 接入自身设置 | cli 4 | `invoke get_cli_settings/get_cli_token`、`save_cli_settings`（异步重启后仍可连接）、`generate_cli_token`（旧远程 token 失效、新 token 生效）实测通过 |

### 纯前端能力（无 IPC，未纳入 CLI 控制面）

- **编解码**（Base64/URL/HTML/Unicode/Hex/压缩/摘要/JWT 等）、**报文比较**（词/行/字节对比）
  是零 IPC 的浏览器本地工具，后端没有对应命令，本轮未新增 CLI 命令复刻。
- 列表/表格呈现、虚拟滚动、列宽拖拽、选中态、右键菜单、截图 Canvas 合成等纯交互表现同理；
  它们依赖的文件写入/对话框/PNG 拼接/长图渲染命令已 CLI 化（localOnly）。

## 3. 本地专属（localOnly）33 条

远程调用全部返回 403 `local_only`（实测 33/33 拒绝，普通命令远程 200）：

- 文件/系统：`open_url`、`read_clipboard_text`、`open_file_dialog`、`save_file_dialog`、
  `pick_directory`、`read_text_file`、`write_binary_file`、`stitch_png_chunks`、
  `render_text_shot_file`、`render_text_shot_clipboard`
- 系统副作用：`install_ca_certificate`、`ensure_firewall_rule`、`mobile_adb_install_ca`、
  `mobile_pairing_start`、`mobile_pairing_stop`、`regenerate_mobile_nickname`
- 启动窗：`finish_startup_splash`、`get_startup_init_state`、`notify_startup_init_state`
- 设置/工程：`save_ui_settings`、`save_shortcuts`、`open_project`、`create_project`、`save_project`、
  `save_project_as`、`clear_recent_projects`、`preview_temp_project_name`、`peek_project_file`、
  `pin_project_configs`
- CLI 自身：`get_cli_settings`、`save_cli_settings`、`generate_cli_token`、`get_cli_token`
  （保存设置/生成 token 采用异步重启监听，避免在旧监听请求中等待自身关闭；调用后稍候重试即可）

## 4. 本轮实测发现并修复

1. **33 条 UI 级能力缺失** → 全部进入能力注册表并实现 dispatch；`/capabilities` 增加
   `localOnly` 字段；服务端/策略对远程 localOnly 调用返回 403 并审计 `local_only`。
2. **CLI 拿不到 9 个事件**（含 `network:credentialsRequired`）→ 共享事件桥改为转发全部 30 个事件，
   浏览器旧桥在 WS 连接侧过滤为 21 个；`dingdong-cli watch` 现可收到凭据提示并驱动
   `respond_network_credentials` 完成交互认证。
3. **能力示例错误**：`upsert_filter_script` 的 `updated_at` 应为 `updatedAt`；`test_mock_script`
   示例 Go 类型应为 `*MockRequest/*MockResponse`；`session_export_tab_yaml` 示例改 `fieldDefs`
   （空配置下 `plans` 返回领域错误）——已修正注册表示例。
4. **对账期间确认的行为约定**：`ensure_firewall_rule` 仅 Windows 生效；`read_clipboard_text`
   空剪贴板返回领域错误；`respond_network_credentials` 需要活跃认证挑战；原生文件对话框
   需要人类交互（CLI 仅可触发/取消）。

## 5. 复测入口

- 自动化全量调用：隔离 `DINGDONG_DATA_DIR` + 隔离 `XDG_*` + Xephyr 显示 + 伪系统命令
  （`xdg-open/gio/pkexec/certutil/adb`）下，对 `/capabilities` 全部 217 条逐条执行
  `dingdong-cli invoke <name> --args <JSON>`，校验退出码与结果；夹具覆盖项目文件、Go 脚本、
  插件目录、过滤脚本、设置包、代理自动化配置、TLS 目标与慢/Auth 本地服务。
- 回归门禁：主仓 `make verify`（含 backend/CLI Rust 测试与 clippy/行数门禁）。
