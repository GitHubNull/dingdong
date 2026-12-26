# IPC 契约

本文件是 Tauri 命令、事件与浏览器调试桥白名单的**唯一完整表**。其他文档只引用计数。

## 1. 命令（217 个）

Rust 侧参数/字段为 `snake_case`，前端 `tauriApi` / mapper 负责与 camelCase 互转。
注册位置：`src/backend/src/lib.rs` 的 `invoke_handler`。

| 领域 | 命令 |
|---|---|
| 系统/文件（10） | `get_app_version`、`get_system_info`、`open_url`、`open_file_dialog`、`save_file_dialog`、`pick_directory`、`write_binary_file`、`read_clipboard_text`、`read_text_file`、`stitch_png_chunks` |
| 工程（17） | `get_project_info`、`get_project_settings`、`save_project_settings`、`clear_recent_projects`、`preview_temp_project_name`、`peek_project_file`、`open_project`、`create_project`、`save_project`、`save_project_as`、`pin_project_configs`、`get_repeater_state`、`save_repeater_state`、`get_highlights_state`、`save_highlights_state`、`get_bookmarks_state`、`save_bookmarks_state` |
| 请求（8） | `get_requests`、`get_request`、`delete_request`、`delete_requests`、`clear_requests`、`get_request_count`、`update_request_metadata`、`get_statistics` |
| 代理（6） | `start_proxy`、`stop_proxy`、`get_proxy_status`、`restart_proxy`、`get_proxy_config`、`save_proxy_listeners` |
| 代理自动化（5） | `get_proxy_auto_config`、`set_proxy_auto_config`、`proxy_auto_test_rule`、`proxy_auto_load_file`、`proxy_auto_save_file` |
| 拦截（9） | `enable_intercept`、`disable_intercept`、`get_intercept_status`、`get_intercept_queue`、`forward_intercepted_request`、`drop_intercepted_request`、`modify_intercepted_request`、`get_intercept_config`、`set_intercept_config` |
| 重放（2） | `replay_request`、`get_replay_history` |
| 攻击（4） | `intruder_run`、`intruder_pause`、`intruder_resume`、`intruder_stop` |
| 过滤（3） | `filter_requests`、`cancel_request_filter`、`validate_filter_match_config` |
| 脚本库（5） | `get_filter_script_library`、`upsert_filter_script`、`set_filter_script_enabled`、`delete_filter_script`、`load_filter_script_file` |
| 目标域（3） | `get_scope`、`save_scope`、`scope_parse_rules_yaml` |
| 站点地图（2） | `list_site_map`、`list_site_map_requests` |
| 插件（16） | `list_plugins`、`add_plugin`、`remove_plugin`、`set_plugin_enabled`、`set_plugin_priority`、`reload_plugin`、`get_plugin_output`、`clear_plugin_output`、`get_plugin_source`、`get_plugin_config`、`set_plugin_config`、`call_plugin_action`、`send_request_to_plugin`、`get_plugin_ui`、`run_plugin_passive`、`log_plugin_ui_message` |
| 日志（6） | `get_log_settings`、`save_log_settings`、`set_log_recording`、`get_log_recording_status`、`get_logs`、`clear_logs` |
| 流量日志（6） | `get_traffic_config`、`save_traffic_config`、`set_traffic_recording`、`get_traffic_requests`、`remove_traffic_entries`、`clear_traffic` |
| 证书（2） | `get_ca_certificate_info`、`install_ca_certificate` |
| 移动端（8） | `get_lan_addresses`、`get_proxy_qr_payload`、`regenerate_mobile_nickname`、`get_ca_pem`、`mobile_adb_install_ca`、`mobile_pairing_start`、`mobile_pairing_status`、`mobile_pairing_stop` |
| 防火墙（2） | `get_firewall_status`、`ensure_firewall_rule` |
| WebSocket（6） | `get_websocket_sessions`、`get_websocket_frames`、`list_websocket_frame_feed`、`get_websocket_frame`、`get_websocket_stats`、`clear_websocket_history` |
| 网络设置（8） | `get_network_config`、`save_network_connections`、`save_network_http`、`save_network_tls`、`save_network_dns`、`respond_network_credentials`、`get_seen_server_certificates`、`get_seen_server_certificate` |
| Mock（4） | `get_mock_config`、`save_mock_config`、`load_mock_script_file`、`test_mock_script` |
| 并发测试（5） | `list_hammer_templates`、`validate_hammer_script`、`start_hammer`、`stop_hammer`、`hammer_status` |
| 设置（9） | `get_ui_settings`、`save_ui_settings`、`get_shortcuts`、`save_shortcuts`、`get_scoped_settings`、`save_scoped_settings`、`clear_scoped_project`、`export_settings`、`import_settings` |
| CLI 接入（4） | `get_cli_settings`、`save_cli_settings`、`generate_cli_token`、`get_cli_token`（仅本地 Tauri 命令，不进入 `/invoke` 能力表与旧白名单；`get_cli_settings` 返回掩码 token 与运行状态） |
| 文本长图（2） | `render_text_shot_file`、`render_text_shot_clipboard` |
| 启动窗（3） | `finish_startup_splash`、`get_startup_init_state`、`notify_startup_init_state` |
| 会话管理（7） | `session_parse_message`、`session_diff_message`、`session_apply_to_request`、`session_export_yaml`、`session_import_yaml`、`session_export_tab_yaml`、`session_import_tab_yaml` |
| 环境变量（3） | `environment_export_yaml`、`environment_import_yaml`、`environment_test_script` |
| 流水线（9） | `pipeline_validate`、`pipeline_test_run`、`pipeline_inject_run`、`pipeline_compile_script`、`pipeline_go_available`、`pipeline_export_yaml`、`pipeline_import_yaml`、`pipeline_set_trace`、`pipeline_manual_run` |
| 权限测试（43） | `authz_list_targets`、`authz_get_target`、`authz_list_all_results`、`authz_clear_runs`、`authz_save_target`、`authz_delete_target`、`authz_list_rules`、`authz_save_rule`、`authz_delete_rule`、`authz_get_config`、`authz_save_config`、`authz_start_run`、`authz_cancel_run`、`authz_list_runs`、`authz_list_results`、`authz_get_result_detail`、`authz_delete_run`、`authz_list_scope_entries`、`authz_save_scope_entry`、`authz_delete_scope_entry`、`authz_get_auto_state`、`authz_clear_dedup_keys`、`authz_export_scope_yaml`、`authz_import_scope_yaml`、`authz_list_dedup_configs`、`authz_save_dedup_config`、`authz_delete_dedup_config`、`authz_export_dedup_yaml`、`authz_import_dedup_yaml`、`authz_list_api_rules`、`authz_save_api_rule`、`authz_delete_api_rule`、`authz_test_api_rule`、`authz_export_api_rules_yaml`、`authz_import_api_rules_yaml`、`authz_reextract_targets`、`authz_export_rules_yaml`、`authz_import_rules_yaml`、`authz_get_test_info`、`authz_save_test_info`、`authz_clear_test_info`、`authz_export_report`、`authz_create_targets` |

约定：

- 文件选择：`open_file_dialog` / `save_file_dialog` 可选 `filters`。
- 二进制写盘：`write_binary_file(path, data_base64)`，上限 64 MiB。
- 文本读盘：`read_text_file(path)` 返回 Base64（上限 4 MiB），供 payload 列表 /
  表达式编辑器的 Load… 使用；不在 `open_file_dialog` 内自动联动。
- 列表查询只返回元数据，不读 body；详情才读 body。
- `filter_requests` 的配置含 `match?: {enabled,mode,simple,yaml}`（与 `script.enabled` 互斥）；
  `validate_filter_match_config(matchConfig)` 预校验匹配规则，返回
  `{ruleCount, errors:[{line?, message}]}`（行号 1 起始，无行号问题省略），不读写数据库。
- 跨 IPC body 一律 Base64；响应按 `Content-Encoding` 解压后再 Base64。
- `get_system_info` 的 memory/runtime/capture 指标是占位零值；状态栏统计来自前端缓存。
- 拦截配置 `set_intercept_config` 整体保存到项目级 `config/intercept.yaml` v2（缺失时继承
  用户级），先校验启用规则正则，非法配置拒绝保存并返回可读错误。
- 代理自动化 `set_proxy_auto_config` 整份校验（正则试编译、TLS host/port 可解析）后原子
  替换并分层持久化（工程级 `config/proxy_auto.yaml` 覆盖用户级）；`proxy_auto_test_rule`
  （kind=`http_request`/`http_response`/`ws`，sampleBase64→resultBase64）只试算不落盘；
  `proxy_auto_load_file`/`proxy_auto_save_file` 为 YAML 导入/导出。三个只读命令
  （get/test/load）在调试桥白名单内，set/save 不在。
  `ProxyAutoConfig` 自 v1.31 起含 `misc` 节（对标 Burp Proxy settings > Miscellaneous）：
  `http10ResponsesToClient`（回客户端响应版本改写，仅 HTTP/1.x 生效）、
  `setConnectionCloseOnResponse`（默认关）、`setConnectionHeaderOnRequests`（默认开）、
  `stripProxyHeaders`（默认开，剥 Proxy-Authorization/Authenticate/Connection）、
  `stripWebsocketExtensions`（默认开）、`unpackRequests`（默认关）/`unpackResponses`
  （默认开，入库即解压后字节）、`suppressErrorMessages`、
  `skipProxyHistory`/`skipProxyHistoryOutOfScope`（跳过历史与插件链，Burp 完全语义）；
  旧 yaml 无 `misc` 字段按默认值加载。keep-alive 复用 network HTTP 节；
  上行 `http10RequestsToServer` 未建模（hudsucker `normalize_request` 强制上行 HTTP/1.1，
  平台限制）。
  `InterceptConfig` 自 v1.31 起含 `startup`（`disable`/`enable`/`restore`，默认 `disable`，
  仅应用启动时生效；工程切换仍恢复切换前运行态）。
- 工程命令：`open_project`/`create_project` 成功时保存当前工程，进程内切换 SQLite/项目配置/
  锁并返回 `ProjectInfoDto`，前端随后刷新页面；不重启应用。`save_project` 原地保存，
  `save_project_as` 切换当前路径；`get_repeater_state`/`save_repeater_state` 读写当前工程 `state/repeater.yaml`；`get_highlights_state`/`save_highlights_state` 读写 `state/highlights.yaml`（选区高亮永久标记）；`get_bookmarks_state`/`save_bookmarks_state` 读写 `state/bookmarks.yaml`（行号书签注释永久标记）
  `state/repeater.yaml`。
- `list_plugins` 返回的 `PluginInfo` 含
  `actions: [{id,title,description,group,sendTarget,singleSelectionOnly,openWorkspace}]`（manifest
  声明的可触发动作清单，供设置-快捷键与「发送到插件」菜单枚举；`group` 为二级菜单分组名，
  缺省 null；触发复用既有 `call_plugin_action`），以及 `icon: string|null`（`ui.icon`）与
  `configSchema`（无 UI 插件的前端兜底表单）。
- `send_request_to_plugin(id, action, requestId)`：「发送到插件」通用命令——读单条请求完整快照
  （含 body，Base64；headers 为捕获时折叠 map 按 key 排序的 `"k: v"` 数组），组装
  `{request:{id,method,url,host,port,isTls,headerList,bodyBase64,contentType,statusCode,responseContentType}, delivery:{actionId,requestId}}`
  payload 后转发给插件 action（复用 5s action 预算）。返回值原样透传插件 action 的
  `{ok, data|error}`；`data.copyText` 被前端复制到剪贴板，`data.ddDialog` 被前端识别为
  弹窗指令（宿主 GModal 内嵌插件 UI iframe 直接弹窗，优先于 `openWorkspace`；契约见
  [插件系统](插件系统.md) §7「插件弹窗」）。前端按 manifest `sendTarget` 动作逐条
  枚举（无 `sendTarget` 的旧插件回退为单入口动作），按 `group` 渲染二级菜单，多选过滤
  `singleSelectionOnly`、`openWorkspace` 先导航，批量发送在前端逐条调用。
- `get_plugin_ui(id)` 返回 `{mode:'inline'|'static', html?, css?, js?, entryUrl?}`：
  inline 模式返回三文件内容；static 模式返回形如
  `http://127.0.0.1:<port>/p/<token>/<id>/index.html` 的 `entryUrl`，由仅绑定 loopback 的
  静态服务提供（32 字节 token、Host 校验、只读插件 `ui/`、仅 GET/HEAD），入口 HTML 注入
  宿主桥。前端据此选择 `srcdoc` 或 iframe `src=` 渲染。属只读命令，在调试桥白名单内。
- `log_plugin_ui_message(id, message)`：插件 UI `window.dingdong.log()` 写全局日志
  （`target=plugin_ui`，≤4 KiB）；属日志写类命令，不在浏览器调试桥白名单内。
- 快捷键：应用内分发与系统全局热键均由前端完成（官方 `global-shortcut` 插件 JS API +
  capability 权限）；绑定经 `get_shortcuts` / `save_shortcuts` 持久化在用户级
  `config/shortcuts.yaml`（不再使用 localStorage）。
- WebSocket：`list_websocket_frame_feed` 跨会话扁平帧列表（JOIN 会话取 url/host/TLS/端口，支持方向/类型/会话/URL 搜索与分页，返回 `{rows,total}`；可选 `sort`（`id`/`direction`/`type`/`size`/`timestamp`/`flags`）与 `order`（`asc`/`desc`）白名单排序，默认 `id DESC`，用于单会话帧表整会话排序）；两处列表都不读 payload，详情才经 `get_websocket_frame`
  取回（text 为明文、binary 为 Base64）；WS 会话/帧入库有 1 MiB 截断标记 `truncated`。
- 流量日志：`get_traffic_requests(before_id?, limit?)` 用 keyset 分页（按 id 倒序，默认 200、
  最大 500），返回 `{items, total, hasMore}`（camelCase）；`save_traffic_config` 校验失败返回
  可读错误；清空/移除只把 `logger_captured` 置 0，不删除 HTTP 历史。
- 攻击：位置为**干净模板的 UTF-8 字节偏移**（`field:"raw"`，需同时提供 `template_text`）；
  后端按原始模板字节从后往前 splice 后重新解析 method/url/headers/body（任意选区；未成对 §
  按字面），baseline 也从模板解析；单变体破坏结构 → 错误行继续。旧字段位置
  （`method` / `url` / `body` / `header:<Name>`）保留兼容，不得与 raw 混用；`template_text`
  缺省走旧路径。payload 集单集上限 20,000、总攻击上限 200,000，超限 `intruder_run` 返回可读
  错误；攻击经 replay 共享内核（`execute_with`）发请求，不写重放历史、不写流量日志，结果仅内存。
- 攻击 `IntruderRunConfig`（serde 默认值保旧 JSON 兼容）：
  - `template_text`：干净模板文本（无 §）；提供时 `positions[]` 必须全部为 `raw`；
  - `positions[]`：raw 位置（干净模板 UTF-8 字节偏移 `start`/`end`）；
  - `resource_pool`：`concurrency`、`delay_ms`、
    `delay_mode`（`fixed` / `random` / `increment`）、`increment_step_ms`、
    `auto_throttle`、`throttle_statuses:[u16]`；
  - `payload_sets[]`：`url_encode_chars`（字符级百分号编码，processing 之后应用）；
    `processing[]` 规则带 `enabled`（默认 true，false 跳过）；
  - `grep`：`match_type`（`simpleString` / `regex`）、`case_sensitive`、
    `exclude_http_headers`、`max_capture_length`；
  - `request_headers`：`update_content_length`（契约占位，reqwest 自动重算）、
    `set_connection`（注入 `Connection: close`）；
  - `error_handling`：`retries`（默认 3）、`retry_pause_ms`（默认 2000，仅网络错误重试）；
  - `attack_results`：`store_requests`、`store_responses`、`baseline`（默认 true，先发
    未修改对照请求，index=0）；
  - `auto_pause`：`enabled`、`mode`（`appears` / `missing`）、`expressions`、
    `match_type`、`case_sensitive`；命中行 `auto_pause=true` 且攻击挂起，可 resume 继续；
  - `grep_payloads`：`enabled`、`case_sensitive`、`exclude_http_headers`、
    `match_pre_url_encoded`（false 时按 `url_encode_chars` 编码后再匹配）；
  - `redirects`：`policy`（`never` / `onSite` / `inScope` / `always`，
    inScope 用目标域求值、失败按不在域内）、`process_cookies`（契约占位）；
  - `http`：`override`、`reuse_http1_connections`（false → 每请求新连接）、
    `prefer_http2`（默认 ALPN 近似）。
- 攻击 `IntruderResultRow` 扩展（均可选/可跳过序列化）：`payload_hits:[bool]`、
  `is_baseline`、`request_base64`（`store_requests` 开启时含原始请求报文）、
  `auto_pause`。
- 移动端：`get_proxy_qr_payload` 返回
  `{url, ips, port, running, caUrl, caPort, fp, nickname, hostname, style, links}`（camelCase）；
  `links` 为每个候选局域网 IP 的 `{ip, url}`，`url` 为第一条链接（兼容字段）。
  连接串为 `dingdong-proxy://v1/connect?h=<ip>&p=<port>[&ca=<http://ip:port/ca.crt>]&fp=<sha256>[&n=<URL 编码昵称>]`
  （`fp` 为根 CA DER SHA-256 冒号分隔大写十六进制，与 `get_ca_certificate_info` 的
  `sha256` 一致；`n` 为设备昵称，`form_urlencoded` 编码，旧 App 忽略该参数）；
  `nickname/hostname/style` 为当前设备身份（昵称风格见 `config/mobile.yaml`）。
  后端负责 `0.0.0.0`→局域网 IP 换算，回环监听时 `url`/`links` 为空。
  调用即启动 CA 下发端点（默认 17890、被占自动换临时端口、仅 `GET /ca.crt`、TTL 30s
  自动停止），弹窗打开期间前端周期调用保活。
- 移动端 `regenerate_mobile_nickname(style?)`：按风格（`elegant|playful|geek|minimal`，缺省
  沿用当前风格）生成新昵称（避开最近 8 个），持久化 `config/mobile.yaml` 后返回完整
  `ProxyQrPayload`（含重算后的 links）；属写命令，不进浏览器调试桥白名单。
- 移动端 `mobile_adb_install_ca`：经系统 PATH 上的 `adb` 把根 CA 一键写入已连接手机的
  系统证书区（需 root 或 userdebug），同步返回 `{success, persistent, message, steps}`
  （逐步命令与输出日志；`persistent=false` 表示 tmpfs 覆盖层写入、重启后失效）。
  该命令不进浏览器调试桥白名单（写设备副作用）。
- 防火墙：`get_firewall_status` / `ensure_firewall_rule(auto)` 返回 `{supported, rulePresent,
  exePath, autoPrompted}`（camelCase）。`supported` 仅 Windows 为 true；`rulePresent` 按系统
  防火墙规则 `Dingdong` 的 Program 字段与当前 exe 路径做大小写不敏感子串比较；`autoPrompted`
  读 `config/firewall.yaml` 标记（`auto=true` 时先写标记再提权，UAC 取消后返回
  `rulePresent=false` 而非错误，之后不再自动提示）。`ensure_firewall_rule` 不进桥白名单。
- 网络设置：`get_network_config` 返回整份 `config`（四节 camelCase）与逐条客户端证书
  `clientCertStatuses`（alias/subject/issuer/keyAlgorithm/intermediateCas/error）；四个
  `save_network_*` 为整节提交，返回 `{config, restarted}`——影响连接器的节在代理运行中会
  试启新监听（失败回滚旧运行时并重启），`http` 的流式/重定向/100 项即时生效；保存成功后
  重建重放客户端并广播 `network:configChanged`。`respond_network_credentials(challengeId,
  reply?)` 应答凭据弹窗（reply 为 null=放弃；120s 无应答自动放行原 401）。
  `get_seen_server_certificates` 返回内存中最多 500 条唯一服务器证书（重启清空）。
- Mock：`save_mock_config(config)` 整体校验后写工程级 `config/mock.yaml`（无工程写用户级），
  非法正则/超限规则/超限脚本或正文整体拒绝并返回可读错误；返回生效配置。
  `load_mock_script_file(path)` 读取 ≤128 KiB 的 `.go` 源文件；`test_mock_script(source,
  request)` 执行一次脚本（`request` 为 `{method,url,headers,bodyBase64}`），返回
  `{status,headers,bodyBase64,durationMs,stderr}`，不写库、不应用 `delayMs`。
  命中规则由代理内部完成，无独立事件；`requests.note` 为 `[Mock] <规则名>`。
- 并发测试：`start_hammer({requestText, scriptText, protocol, port?})` 整体校验（协议
  http/https、报文解析、Host 头、脚本内 `SetConcurrency/SetPipeline/SetTimeout/SetBlast/
  SetBlastDelay` 提取与上限校验）后按脚本源码哈希复用编译缓存（未命中则 go build 三件套：
  固定 main.go 胶水 + `hammer/hammer` API 包 + 用户 `Attack()`），启动 Rust 引擎与脚本
  宿主子进程；已有运行中时拒绝。`validate_hammer_script(scriptText)` 仅做编译检查。
  `hammer_status` 返回 `{running}`。并发测试流量不经过代理、不入库，结果仅经事件推送。
- 权限测试：`authz_get_target(id)` 取目标完整报文与基线响应（body Base64，编辑器加载用）；
  `authz_list_all_results(targetId?, limit?)` 跨运行扁平越权记录（results⋈runs⋈targets
  JOIN，按结果 id 倒序，含目标 method/url/api 摘要，不读 body）；
  `authz_clear_runs()` 清空全部运行与结果（目标保留）；
  `authz_save_target` 保存测试目标（基准请求快照 + 可选持久化基准响应，
  同时按当前 API 提取规则计算 `api` 标识、按去重配置链计算 `dedup_key`）；
  `authz_create_targets(requestIds)` 批量建目标：批次开始清空运行时去重集，批量内按
  最高优先级启用配置的保留策略（FIRST/LAST/MIDDLE）去重，再查运行时集合，
  返回 `{created, skipped}`；`authz_start_run` 整体校验后写运行记录并 spawn 后台任务：
  基准（持久化快照优先，否则基线会话执行回填）→ 匿名组合（基线会话字段全空，空值=移除
  语义）→ 逐（会话 × ID 载荷）经 replay 内核执行（`SessionChannel::Authz` 通道，自动替换
  默认关，手动替换独占），重放配置真实生效（请求超时 tokio timeout 包裹、失败重试
  1+retryCount、重试/重放间隔、max_concurrent 组合级并发、realtime/batch 入库策略），
  每组合经三层判决（空 Body 专项 → 全局唯一活跃规则组（AND/OR 混合）→ 相似度兜底
  （阈值默认 0.7，无活跃组时内置「SIMILARITY > 0.90」安全网，首次初始化播种为
  可编辑的「默认相似度规则组」DB 行））后入库；相似度按 Content-Type 路由 JSON 树形/
  XML 树形/Jaccard 3-gram/二进制长度比，噪声归一化（时间戳/UUID/JWT/hex/Base64）防误报；
  `authz_cancel_run` 置取消令牌，执行循环在下一组合前响应。结果行含请求/响应快照
  （单边截断 256 KiB + `bodyTruncated`），列表不读 body、详情才读。流量不经过代理、
  不入 HTTP 历史。规则组 YAML（`authz_export_rules_yaml`/`authz_import_rules_yaml`，
  `version: "2"` + `judgment_rule_groups`，与 repeaterManger 同 key 互导，合并按条件全等
  去重、替换先清空）；`persistent=true` 的规则组同步用户级 `config/authz-rules.yaml`，
  工程打开时按条件全等去重合并回工程。Scope/去重/API 规则见下两条。
- 权限测试自动化：`authz_save_scope_entry` 整表 CRUD（URL 通配全串匹配：`.` 转义、
  `*`→任意串、`?`→单字符）；`authz_save_config` 携带 `autoTestEnabled`/`useTargetScope`
  等整份校验保存；自动化测试钩子挂在代理响应落库后（缓冲与流式共用收口），门控链
  总开关 → 存在启用会话 → Scope（自定义条目 OR 叠加目标域）→ 运行时去重集 →
  建目标（基线=捕获响应快照）并以全部启用会话执行 auto 运行；`authz_get_auto_state`
  返回 `{enabled, processedCount}`，`authz_clear_dedup_keys` 清运行时去重集。
  去重配置链（6 策略 PATH/API/JSON_BODY_FIELD/XML_BODY_FIELD/FORM_FIELD/URL_PARAM，
  priority 升序首个成功胜出、全失败回退 PATH）；storage=global 的去重配置与 global=true 的
  API 规则驻用户级 YAML（`config/authz-dedup.yaml` / `config/api-extraction-rules.yaml`，
  与参考同 key），工程级行存项目 DB；API 规则 4 来源 × 4 方法（REGEX/SUBSTR/JSON_PATH/
  XPATH 子集），first-match-wins，`authz_test_api_rule` 试算、`authz_reextract_targets`
  重算全部目标 API 标识；`authz_export_report(format=html|md, runId?)` 生成报告内容
  （默认每个目标最近一次运行），前端经 `save_file_dialog` + `write_binary_file` 落盘。
- 设置：`get_ui_settings` / `save_ui_settings` 读写用户级 `config/ui.yaml`（`language` +
  `codeFont`（默认内置 Sarasa Mono SC，`version=2`；v1 旧默认字体栈仅在加载/设置包导入时
  迁移，保存不迁移）+ `showSessionEntry`（会话管理入口显隐，默认开）+ `showAuthzEntry`
  （权限测试入口显隐，默认关）+ `repeaterAutoJump`
  （发送到重放后自动跳转并定位条目，默认关）+ `onboardingCompleted`
  （新手引导完成标记，默认 false，完成与跳过都写 true）+ `startupSound{enabled,preset}`
  （启动提示音，默认 `enabled=true` + `preset=moyeBell`；preset 白名单
  `moyeBell`/`clearDingdong`/`nightChime`，白名单外保存拒绝）+ `startupAnimation{enabled,style}`
  （启动动画，默认 `enabled=true` + `style=modern`；style 白名单 `modern`/`elegant`/`playful`，
  与 `startupSound` 互斥，同开保存拒绝；`version=4` 时旧文件两者同开自动关 `startupSound`），
  整份提交，非法值整体拒绝）；
  启动窗：`notify_startup_init_state(payload)` 由主窗广播后台初始化进度（`splash` 窗监听
  `startup:init-progress` 展示）；`finish_startup_splash(style,muted)` 关启动窗、显主窗并广播
  `startup:splash-finished`（主窗据此播放专属启动成功单音，幂等只处理一次）；
  `get_startup_init_state()` 返回后端保留的最新进度/完成快照，供晚注册的监听器补态；
  `get_shortcuts` / `save_shortcuts` 读写
  `config/shortcuts.yaml`（`{version,builtin,plugin}`，仅结构校验）。`get_scoped_settings(kind)`
  对 `scope|intercept|traffic|mock|proxyAuto|session|environment|pipeline` 返回 `{user,project,effective,defaults,warnings}`
  （`project` 为 null 表示无项目覆盖），`save_scoped_settings(kind,scope,config)` 按作用域校验
  写入并刷新运行时快照、标记工程 dirty，`clear_scoped_project(kind)` 删除项目级覆盖并回退
  用户配置。`export_settings(path,scope)` 写设置包 YAML（`format: dingdong-settings`、
  `version: 1`，`scope=user|project|all`，项目段仅显式覆盖；不含证书/私钥/最近工程/会话管理、
  环境变量与流水线明文配置）；
  `import_settings(path)` 先整份预校验、失败零改动，逐段应用时运行期失败逆序回滚，
  返回 `{applied,warnings}`。三个只读命令在调试桥白名单内，写/导入/导出命令不桥接。
- 会话管理：配置读写复用 scoped（`kind=session`，用户级 `config/session.yaml`、项目级覆盖，
  整份校验后原子替换；激活会话全局唯一、禁用会话自动取消激活由后端强制）。7 个专用命令
  只做报文处理与导入导出：`session_parse_message(rawBase64)` 五级降级解析返回
  `{matchSource,planName?,candidates[]}`（关键词预勾选）；`session_diff_message(sessionId,
  rawBase64)` 返回四态 diff（默认勾选 updated/new）；`session_apply_to_request(sessionId,
  requestData)` 手动替换试算返回替换后的 `requestData`；`session_export_yaml` 返回
  `version/exportTime/sessions[]` YAML 字符串（含明文 token，前端落盘前提示敏感）；
  `session_import_yaml(yaml,scope)` 校验后并入目标作用域配置。子页签级
  `session_export_tab_yaml(tab)` / `session_import_tab_yaml(tab,yaml,scope)`（tab ∈
  `fieldDefs`/`plans`/`defaultFields`）导出/导入单页签内容：导入为合并去重（字段定义键
  `(fieldName,position,expression)`、方案键 name、默认字段键 `(name,location,expression)`
  且内置条目跳过），方案文件顶层内嵌其引用的字段定义与默认字段，导入时按内容复用现有 id 或
  新建（内嵌默认字段作为自定义条目追加）并重建 `fieldIds`，悬空引用丢弃；返回
  `{imported,skipped,importedFieldDefs}`。方案 `fieldIds` 可引用字段定义与默认字段
  （内置默认字段 id 稳定为 `builtin:<位置>:<表达式>`，自定义为 uuid）。自动替换在
  重放/攻击执行内核与代理捕获 handler 内按 总开关→通道开关（重放/攻击默认开、代理默认关）→
  作用域→存在启用激活会话 判定链生效，无独立事件。
- 环境变量：配置读写复用 scoped（`kind=environment`，用户级 `config/environment.yaml`、项目级
  覆盖在工程 `config/environment.yaml`；整份校验后原子替换；含明文令牌，**不进入设置包**）。
  `mode` 为 `simple`（使用 `variables`）或 `advanced`（使用 `environments[]` 中激活环境；
  无激活/不存在时回退首个环境）；`scopes{history,repeater,intruder,authz}` 控制替换作用通道
  （历史与重放默认开，攻击/权限测试默认关；流量日志不参与替换）。3 个专用命令：
  `environment_export_yaml` 返回参考格式 v1.0 YAML（`args[]` snake_case 字段 +
  `environments[]` + `mode` + `scopes` + `active_environment_id`，含明文值）；
  `environment_import_yaml(yaml, scope, targetEnvironmentId?)` 上限 8 MiB，按变量名/环境名
  去重跳过同名项，高级模式写入目标环境（缺省为激活环境；无环境时新建「默认环境」），返回
  `{importedArgs, skippedArgs, importedEnvironments, skippedEnvironments, config}`；
  `environment_test_script(source, variable)` 试算 Go 脚本（10s 超时、输出 ≤4 MiB），返回
  `{value, stderr, durationMs}`。替换语法 `{{name}}`：URL 路径/查询逐值百分号编码，请求头跳过
  `host`/`content-length`/`transfer-encoding`，正文按 Content-Type 走 urlencoded / multipart
  非文件部件 / 原样 UTF-8 文本；未定义或禁用变量保持字面量，每个变量每请求只生成一次。
  代理请求在会话自动替换之后、Mock 与入库之前生效（通道 `History`）；重放/攻击/权限测试在
  重放执行内核中先于会话替换生效（通道 `Repeater`/`Intruder`/`Authz`）。无独立事件。
- 流水线：配置读写复用 scoped（`kind=pipeline`，用户级 `config/pipeline.yaml`、项目级覆盖在
  工程 `config/pipeline.yaml`；图参数可能含明文密钥，**不进入设置包**）。9 个专用命令：
  `pipeline_validate(config)` 整份校验（环/悬空/注释连线/scriptId 引用/限额）；
  `pipeline_test_run({graph,direction,method,url,statusCode?,headers?,bodyBase64})` 对未保存
  图试算，返回 `{applied,direction,method,url,statusCode,headers,bodyBase64,vars,outcomes,steps[]}`
  （每步含节点出入参报文，`applied=false` 表示图级 fail-open 放弃改动）；
  `pipeline_inject_run({graph,nodeId})` 从 inject 节点起跑下游子图并输出调试，返回同试算 DTO；
  `pipeline_compile_script(script)` Go 脚本编译测试；`pipeline_go_available()` 探测 Go 工具链；
  `pipeline_set_trace(enabled)` 实时轨迹开关（开启后真实流量经 `pipeline:trace` 推送轻量轨迹）；
  `pipeline_export_yaml(config,kind,graphId?)` 返回 YAML 字符串（`kind=graph` 自动打包引用的
  Go 脚本，`format: dingdong-pipeline-graph`；`kind=config` 整份，`format: dingdong-pipeline-config`；
  首行附明文密钥脱敏注释）；`pipeline_import_yaml(yaml,current,mode?)` 自动识别单图/整份，
  单图重复跳过、冲突重生成 ID 并重映射 scriptId，整份 `mode=merge|replace`（默认 merge），
  返回 `ImportOutcome{kind,config,importedGraphs,skippedGraphs,importedScripts,skippedScripts}`
  （只返回新草稿，落盘仍由前端保存）；
  `pipeline_manual_run({requestId,side,graphId})` 手动执行已保存 manual 图：`requestId` 接受
  数字或纯数字字符串、`side=request|response`；直接读 DB 持久化快照（不经插件 `decode_detail`），
  要求 `hook=manual && enabled && 方向匹配`（不看全局开关），以 `TraceMode::None` 执行，返回
  `{requestId,side,graphId,graphName,ok,applied,error,direction,method,url,statusCode,headers,bodyBase64,durationMs,outcomes}`；
  节点失败 `ok=false` 不抛错（报文保持输入），查找/校验错误抛 Err；命令不写库/不发网/不发事件
  （图内显式 `httpRequest`/`exec`/`file` 节点会实际执行）。`manual` 钩子豁免启用互斥与全局开关。
  重放 `request_data.manualPipeline` 绑定在 `replay_request` 内严格加密（仅 Repeater 通道、跳过被动
  PreSend、流式路由拒绝；加密成功前失败返回 `MANUAL_PIPELINE_BLOCKED:` 前缀错误且不落流量日志/
  重放历史）。实时调试事件见 §2 `pipeline:debug`。
- 目标域：`scope_parse_rules_yaml(yaml,kind)` 只读解析分区规则文件（`{version:'1.0',kind,
  rules[]}`，kind 必须与目标分区一致，按当前高级控制开关校验每条规则），返回
  `ScopeRule[]`；合并（`prefix.trim()` 去重）或覆盖由前端完成，`save_scope` 整份落盘。
- 查询上限：`get_replay_history` 默认 100、最大 1000；`list_site_map_requests` 默认 100、
  最大 5000；`get_logs` 默认 500、最大 10,000。前端历史列表初始加载 1000、内存上限 2000。

## 2. 事件（32 个）

常量在 `src/backend/src/events.rs`。payload 为平铺 DTO，前端 adapter 解包
`event.payload`；必要时兼容 `payload.request`。

| 事件 | payload | 说明 |
|---|---|---|
| `request:captured` | `RequestDto`（平铺，`body` 恒为空串） | 请求入库后发出 |
| `response:captured` | `ResponseDto`（平铺，`body` 恒为空串） | 响应处理/入库后发出 |
| `proxy:statusChanged` | `{running, port, listeners:[{host,port,running}]}` | 代理启停/监听变化；`port` 为首个监听端口，停止为 0 |
| `intercept:statusChanged` | `{enabled}` | 拦截开关 |
| `intercept:queueUpdated` | `InterceptView[]` | 队列快照，携带 `body` / `requestBody` 与解码字段；HTTP `kind=http`、WS `kind=websocket`、响应条目 `kind=response`（响应字段为 `responseHeaders` / `responseBody` / `responseStatus`） |
| `request:updated` | `{id, note, color}` | 插件 annotate 打标后行刷新 |
| `plugin:statusChanged` | `{id, status, error?}` | `status`：`stopped` / `starting` / `running` / `error` |
| `plugin:output` | `{id, entry:{seq,ts,stream,level,message}}` | 插件输出/错误流 |
| `plugin:finding` | `{pluginId, requestId, severity, title, detail}` | passive 分析发现；前端目前只存内存，无列表 UI |
| `websocket:sessionCaptured` | `WsSessionDto` | WS 握手预注册会话（先于任何帧事件） |
| `websocket:frameCaptured` | `WsFrameDto`（无 payload，含 `preview`） | 数据帧入库后发出；Ping/Pong/Close 也入库并广播 |
| `websocket:sessionClosed` | `{id, status, closeCode?, closeReason?, endedAt?}` | 会话关闭（正常/异常） |
| `traffic:entryPromoted` | `RequestDto`（平铺，`logger_captured=true`） | 代理：响应阶段通过捕获过滤器、写库成功后发出；重放：条目进入流量日志时发出（含失败重放，`status_code=0` / `has_response=false`）；前端置顶合并 |
| `intruder:progress` | `{attackId, done, total, results:[IntruderResultRow]}` | 攻击批量攻击进度；runner 每 50ms 或满 20 条聚合发一次 |
| `intruder:finished` | `{attackId, reason, total, errorCount}` | 攻击结束；`reason`：`completed` / `stopped` |
| `network:credentialsRequired` | `{challengeId, host, authType, realm, scheme, authScope, timeoutMs}` | 平台认证失败且开启「提示凭据」；前端弹窗经 `respond_network_credentials` 应答（120s 超时） |
| `network:configChanged` | `{section, restarted}` | 网络设置保存成功；`section`：`connections`/`http`/`tls`/`dns` |
| `replay:streamChunk` | `{streamId, data}` | 流式重放正文分块（`data` 为 Base64）；命令返回 `{streaming:true, streamId, statusCode, status, headers}` 后逐块推送 |
| `replay:streamEnd` | `{streamId, durationMs, truncated}` | 流式重放结束（先落库再发；`truncated` 表示超过 32 MiB 存储上限） |
| `project:statusChanged` | `{dirty, saving, lastSavedAt, revision, updatedAt, path, temporary, error, operation?, stage?, progress?}` | 工程保存/打开/新建/另存为状态与阶段进度；`operation`/`stage`/`progress` 仅在操作进行时出现；前端工程面板、状态栏与进度遮罩更新；调试桥不转发 |
| `hammer:statusChanged` | `{running}` | 并发测试开始/结束 |
| `hammer:progress` | `{rows:[HammerProgressRow]}` | 结果行批量推送（50ms 或满 100 行聚合）；`kind=result` 行含 `id/reqId/vu/iteration/statusCode/length/durationMs/requestTime/responseTime/note/markColor/markNote/request/response`（原始报文截 64 KiB，err 行 `statusCode=0` 且 `note`=错误），`kind=mark` 行为回调标记补色（`id` 为展示行号） |
| `hammer:log` | `{level, message}` | 脚本 `hammer.Log` 输出（level 0=DEBUG 1=INFO 2=WARN 3=ERROR） |
| `hammer:issue` | `{issueType, markColor, markNote}` | 脚本 `hammer.MarkIssue`，按 `issueType` 去重只发一次 |
| `hammer:finished` | `{total, success, failed, avgMs, maxMs, minMs, durationMs, rps}` | 并发测试收尾统计（停止/异常/正常结束都发） |
| `authz:progress` | `{runId, completed, total, escalated}` | 权限测试每组合完成时推送 |
| `authz:finished` | `{runId, status, completed, total, escalated}` | 权限测试运行结束；`status`：`finished` / `cancelled` / `error` |
| `authz:targetsChanged` | `{}` | 自动化测试/批量创建新增目标后推送，前端刷新目标列表 |
| `pipeline:debug` | `PipelineDebugPayload`：`{source:'live', graphId, graphName, hook, nodeId, nodeName, kind, label, output, ok, skipped, error, durationMs, applied, message:{direction,method,url,statusCode,headers,bodyBase64}, vars, timestamp}` | 仅 `listenLive=true` 的流水线 debug 节点在真实流量执行时发出（默认关）；前端调试面板追加条目 |
| `pipeline:trace` | `{source:'live', runSeq, at, graphId, graphName, hook, direction, applied, durationMs, droppedRuns, truncated, nodes:[{nodeId,kind,active,ok,skipped,error,ports,framesIn,framesOut,dropped,durationMs,atMs}], edges:[{from,to,fromPort,frames}], failedNodeId}` | `pipeline_set_trace` 开启后真实流量经门控（250ms 节流）推送的轻量轨迹（不含 body/vars/headers）；前端画布连线流动效 |
| `startup:init-progress` | `{progress, currentTaskId, done}` | 主窗后台初始化进度，`splash` 透明启动窗监听并渲染进度条；常量在 `commands/splash.rs` |
| `startup:splash-finished` | `{style, muted}` | 启动动画完成/跳过后由 `finish_startup_splash` 广播；主窗播放与风格匹配的专属启动成功单音（`muted` 时跳过）；不转发浏览器调试桥 |

前端行为：

- 请求事件 50ms 批量合并；响应事件早于批次到达时进 pending，入表时合并。
- 初始加载 1000 条，内存上限 2000，分页 50/100/200/500。
- 流量日志：初始 200 条，`loadEarlier` 按尾部 id 继续向前翻页；提升/捕获事件按 id 去重，
  内存上限 5000 条（超出丢最旧，游标独立可再加载）；切回页面时 `refresh()` 整页重拉最新 200 条。
- 日志页无事件，500ms 轮询 `get_logs(after_id)`。

## 3. CLI 接入控制面与浏览器调试桥

`web_debug` 模块在 release 构建也编译，运行时按 `config/cli.yaml` + 环境变量决定是否监听：开发构建默认开启、生产构建默认关闭（`enabled` 省略按构建默认，`DINGDONG_CLI=1|0` 覆盖）。

| 项 | 事实 |
|---|---|
| 监听 | 默认 `127.0.0.1:1421`；仅 `remoteEnabled=true` 且 `remoteToken` 有效（≥16 字符）时按 `listenHost` 绑定（可非回环），否则强制 loopback；`DINGDONG_CLI_HOST`/`DINGDONG_CLI_PORT`（旧 `DINGDONG_WEB_DEBUG_PORT`）可覆盖 |
| HTTP | `POST /invoke`（body `{name,args}`）、`GET /capabilities`（`{version:1,commands:[...]}`）；Bearer token |
| WebSocket | `/events`，首帧 `{type:"auth",token}`（5s 内）；升级阶段校验回环/Origin/远程开关，远程升级后首帧仅接受远程 token |
| 鉴权 | 回环：bootstrap token 或 remoteToken；非回环：必须 `remoteEnabled` + 有效 remoteToken（≥16 字符）且 `Authorization: Bearer` 常量时间比较（缺 401 / 错或未开远程 403）；控制面拒绝带 `Origin` 的请求（仅回环 + Vite 1420 Origin 保留旧浏览器开发桥）；回环 Host 仅允许 `127.0.0.1`/`localhost`/`[::1]` + 实际端口（防 DNS rebinding）；不下发通配 CORS、不使用 cookie |
| 能力分流 | 带 Vite Origin 的回环请求 → 旧只读白名单（**132** 命令，浏览器开发调试）；无 Origin 的 CLI 请求 → 完整能力注册表（**217** 命令，`web_debug/capabilities/`，覆盖全部 IPC，含写操作；每条返回 `localOnly` 标记）；远程请求只能调用非 localOnly 的 184 条，33 条 localOnly 返回 403 `local_only` |
| token | 每次启动生成 32B 随机 URL-safe Base64 bootstrap token，写 `config/cli.runtime.json`（0600）；debug 构建额外镜像旧 `src/backend/target/dingdong-web-debug.json`（`{token,port}`，`DINGDONG_WEB_DEBUG_CONFIG` 覆盖；Vite dev server 经 `/__dingdong_debug__/config` 同源提供）；停止/退出删除 |
| 远程 token 管理 | 设置页「工具 → CLI 接入」生成/重置（旧 token 立即失效）/复制；存 `config/cli.yaml`（0600，不入设置包）；`DINGDONG_CLI_TOKEN` 可覆盖 |
| 审计 | 每次控制面调用写 tracing target `cli_audit`：`command`、`source`（IP）、`remote`、`ok`、`error_code`、`duration_ms`；不记录参数/正文/token |
| 运行期切换 | 保存设置立即重启监听；绑定失败回滚旧配置并返回错误；关闭时不监听并清理 bootstrap 文件 |
| WS 首帧 | 鉴权成功后发送 `debug:ready` 与代理/拦截状态快照 |
| 事件转发 | CLI `watch` 转发全部 **30 个**事件（`events.rs` 全部常量，另加 `network:credentialsRequired`、`network:configChanged`、插件 3 个、`request:updated`、`replay:streamChunk/End`、`project:statusChanged`）；带 Vite Origin 的旧浏览器桥在 WS 侧过滤为 **21 个**：`request:captured`、`response:captured`、`proxy:statusChanged`、`intercept:statusChanged`、`intercept:queueUpdated`、`websocket:sessionCaptured`、`websocket:frameCaptured`、`websocket:sessionClosed`、`traffic:entryPromoted`、`intruder:progress`、`intruder:finished`、权限测试 3 个（`authz:progress`/`authz:finished`/`authz:targetsChanged`）、并发测试 5 个（`hammer:statusChanged`/`hammer:progress`/`hammer:log`/`hammer:issue`/`hammer:finished`）与流水线 2 个（`pipeline:debug`、`pipeline:trace`） |
| 前端 | `webDebugAdapter` 映射 25 个事件名，但浏览器桥只推送上述 21 个；CLI `watch` 可收到全部 30 个；断线重连后请求 store 重新加载历史，修改类命令不自动重试 |

CLI 能力注册表（**217** 命令，`/capabilities`，覆盖全部 IPC）：

- **普通（184 条，本地+远程可用）**：requests/statistics、proxy、intercept、replay、sitemap、scope、filter、filter_script、traffic、websocket、mock、session、environment、pipeline（含 manual）、intruder、hammer、authz（含 ext）、proxy_auto、network、logs、plugins（含 send）、settings 分层配置读写与设置包导入导出、project 信息与状态读写、系统信息、cert/firewall/mobile 只读。
- **localOnly（33 条，仅回环可用；远程 403 `local_only`）**：系统/文件（`open_url`、`read_clipboard_text`、`open_file_dialog`、`save_file_dialog`、`pick_directory`、`read_text_file`、`write_binary_file`、`stitch_png_chunks`）、长图（`render_text_shot_file`、`render_text_shot_clipboard`）、系统副作用（`install_ca_certificate`、`ensure_firewall_rule`、`mobile_adb_install_ca`、`mobile_pairing_start`、`mobile_pairing_stop`、`regenerate_mobile_nickname`）、启动窗（`finish_startup_splash`、`get_startup_init_state`、`notify_startup_init_state`）、设置/工程（`save_ui_settings`、`save_shortcuts`、`open_project`、`create_project`、`save_project`、`save_project_as`、`clear_recent_projects`、`preview_temp_project_name`、`peek_project_file`、`pin_project_configs`）、CLI 自身设置（`get_cli_settings`、`save_cli_settings`、`generate_cli_token`、`get_cli_token`）。
- **发现**：`dingdong-cli commands/schema` 读取 `/capabilities`（每条含 `localOnly` 字段）；参数以 `args` JSON 对象传递（`snake_case` 键）；其余 184 条之外的 UI 级命令通过 `invoke` 调用。编解码/报文比较是零 IPC 的前端本地工具，不在控制面注册表内。
- **CLI 客户端**：独立 crate `src/cli`（`dingdong-cli`）；全局 `--endpoint/-e`、`--token`、`--token-file`、`--pretty`、`--timeout-ms`、`--bootstrap`；本地自动发现 `config/cli.runtime.json`（`DINGDONG_CLI_ENDPOINT`/`DINGDONG_CLI_TOKEN`/`DINGDONG_CLI_TOKEN_FILE` 覆盖），显式非回环 `--endpoint` 不自动带本地 bootstrap token；输出 JSON + 退出码（0 成功/1 命令错误/2 参数或未知命令/3 鉴权拒绝/4 连接发现超时）。

### 浏览器调试桥只读白名单（旧，仅本机 Vite Origin）

白名单排除的 85 个命令：

系统/文件：`get_app_version`、`save_file_dialog`、`pick_directory`、`write_binary_file`、
`stitch_png_chunks`、`render_text_shot_file`、`render_text_shot_clipboard`（长图渲染/写目标文件；
只读放行 `get_system_info`、`open_url`、`open_file_dialog`、`read_clipboard_text`、`read_text_file`）；
请求：`delete_request`、`get_request_count`；
工程：`save_project`、`save_project_as`、`open_project`、`create_project`、
`save_project_settings`、`clear_recent_projects`、`pin_project_configs`、`save_repeater_state`、`save_highlights_state`、`save_bookmarks_state`；
拦截：`set_intercept_config`；代理自动化：`set_proxy_auto_config`、`proxy_auto_save_file`；
Mock：`save_mock_config`、`test_mock_script`（只读放行 `get_mock_config`、
`load_mock_script_file`）；
日志：`save_log_settings`、`set_log_recording`、`clear_logs`；
流量日志：`save_traffic_config`、`set_traffic_recording`、`remove_traffic_entries`、
`clear_traffic`；
网络设置：`save_network_connections`、`save_network_http`、`save_network_tls`、
`save_network_dns`、`respond_network_credentials`（只读放行 `get_network_config`、
`get_seen_server_certificates`、`get_seen_server_certificate`）；
移动端：`mobile_adb_install_ca`（写设备副作用）、`regenerate_mobile_nickname`（写昵称）、
`mobile_pairing_start`、`mobile_pairing_stop`（配对控制写操作；只读放行 `mobile_pairing_status`）；
CLI 接入：`get_cli_settings`、`save_cli_settings`、`generate_cli_token`、`get_cli_token`（进入 `/invoke` 能力表并标记 localOnly 仅回环；不进入旧浏览器白名单）；
防火墙：`ensure_firewall_rule`（UAC 提权写操作；只读放行 `get_firewall_status`）；
插件：`log_plugin_ui_message`（日志写类）；
设置：`save_ui_settings`、`save_shortcuts`、`save_scoped_settings`、`clear_scoped_project`、
`export_settings`、`import_settings`；
会话管理：`session_import_yaml`、`session_import_tab_yaml`（写类；只读放行
`session_parse_message`、`session_diff_message`、`session_apply_to_request`、
`session_export_yaml`、`session_export_tab_yaml`）；
环境变量：`environment_import_yaml`（写类；只读放行 `environment_export_yaml`、
`environment_test_script`）；
启动窗：`finish_startup_splash`、`notify_startup_init_state`（写窗口/共享状态副作用；
只读放行 `get_startup_init_state`；`startup:init-progress`/`startup:splash-finished`
仅原生 `splash` 窗进程内监听，不经桥转发）；
权限测试：`authz_save_target`、`authz_delete_target`、`authz_clear_runs`、
`authz_save_rule`、`authz_delete_rule`、
`authz_save_config`、`authz_delete_run`、`authz_save_scope_entry`、`authz_delete_scope_entry`、
`authz_clear_dedup_keys`、`authz_export_scope_yaml`、`authz_import_scope_yaml`、
`authz_save_dedup_config`、`authz_delete_dedup_config`、
`authz_export_dedup_yaml`、`authz_import_dedup_yaml`、`authz_save_api_rule`、
`authz_delete_api_rule`、`authz_export_api_rules_yaml`、`authz_import_api_rules_yaml`、
`authz_reextract_targets`、`authz_export_rules_yaml`、`authz_import_rules_yaml`、
`authz_save_test_info`、`authz_clear_test_info`、`authz_export_report`、`authz_create_targets`
（写类与导入导出/报告不放行；`authz_start_run`/`authz_cancel_run` 与 `intruder_run`/
`start_hammer` 同属测试动作放行，只读放行 `authz_list_targets`、`authz_get_target`、
`authz_list_all_results`、`authz_list_rules`、
`authz_get_config`、`authz_list_runs`、`authz_list_results`、`authz_get_result_detail`、
`authz_list_scope_entries`、`authz_get_auto_state`、`authz_list_dedup_configs`、
`authz_list_api_rules`、`authz_test_api_rule`、`authz_get_test_info`）。

工程只读放行 `get_project_info`、`get_project_settings`、`preview_temp_project_name`、
`peek_project_file`、`get_repeater_state`、`get_highlights_state`、`get_bookmarks_state`；写类命令与 `pick_directory` 不桥接。
`get_project_settings` / `save_project_settings` 的工程用户设置含
`recentProjectsDisplayLimit`（最近工程展示数量，1–50，默认 9；最近工程最多保留 50 条）、
`backupEnabled`（自动备份开关，默认 `true`）与 `backupIntervalSeconds`（备份间隔，
60–5400 秒，默认 900）。

日志与流量日志写类命令在桥中为**只读**（流量日志仅放行 `get_traffic_config`、
`get_traffic_requests`）；插件命令（含 add/remove/config/action 与
`send_request_to_plugin`）均在白名单内，唯一例外是日志写类 `log_plugin_ui_message`
（插件 UI 的 `dingdong.log` 在桥下静默失败）。
攻击 4 个命令全量放行；`intruder:progress` / `intruder:finished` 已加入转发事件
（只读转发，progress 高频且 payload 较大，浏览器端带宽与内存自担）。
并发测试 5 个命令全量放行（`start_hammer`/`stop_hammer` 有运行副作用，但仅限本机
调试会话），5 个 `hammer:*` 事件全部转发。
旧浏览器调试桥只用于开发期浏览器 UI 调试，不得当作生产数据 API；生产 AI 接入使用 CLI 控制面（受开关/token/审计保护），也不得把 8888 代理端口当 UI API。

## 4. 契约变更流程

新增/修改命令或事件时，必须同步：

1. Rust 命令实现与 `lib.rs` 注册 / `events.rs` 常量与 emit。
2. `dto/` 结构与前端类型。
3. `tauriApi.ts`、adapter、`ipcApiService.ts`。
4. 本文件的命令/事件表与计数、根 `AGENTS.md` 计数、`doc/ai/功能状态.md`（如涉及能力变化）。
5. 调试桥白名单（`web_debug/whitelist.rs`，浏览器只读）与 CLI 能力注册表（`web_debug/capabilities/`）；同步 `web_debug/tests.rs` 与 capabilities 测试。

详细步骤见[扩展工作流](扩展工作流.md)。
