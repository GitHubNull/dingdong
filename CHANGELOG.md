# Changelog

本项目的所有显著变更记录在此文件。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.50.0] - 2026-12-26

### Added

- **CLI 接入（AI 编程代理调试联调 + 生产抓包测试协助）**：新增独立二进制 `dingdong-cli`（独立 crate `src/cli`，`make cli` 构建，Release 附带三平台产物），通过扩展后的 `web_debug` 控制面操作运行中的叮咚，覆盖全部 UI/IPC 能力（代理/抓包/拦截/重放/流水线/会话/环境变量/Mock/Scope/日志/插件/网络设置/攻击/并发/权限测试/工程生命周期/UI 设置/证书安装/移动端配对/文件与长图截图等，共 **217** 条能力注册表，`GET /capabilities` 及 `dingdong-cli commands` / `schema <command>` 可发现）。
  - **环境默认与开关**：开发构建默认开启并仅监听 `127.0.0.1:1421`（本地自动发现 `config/cli.runtime.json` 运行时 token）；生产构建默认关闭，可在「设置 → 工具 → CLI 接入」显式开启；环境变量 `DINGDONG_CLI=1|0` / `DINGDONG_CLI_HOST` / `DINGDONG_CLI_PORT` / `DINGDONG_CLI_REMOTE` / `DINGDONG_CLI_TOKEN` 覆盖，旧 `DINGDONG_WEB_DEBUG*` 保留兼容别名。
  - **远程访问与安全**：远程调用必须显式开启远程访问并配置 ≥16 字符远程访问 token（设置页生成/复制/重置，重置后旧 token 立即失效；存 `config/cli.yaml` 0600，**不进入设置包**）；非回环请求常量时间校验 Bearer token（缺失 401 / 错误或未开启远程 403），控制面拒绝带 `Origin` 的请求、不下发通配 CORS、回环 Host 校验防 DNS rebinding；本地回环与 Vite 1420 旧浏览器调试桥保留 132 条只读白名单。
  - **UI 级能力补齐与 localOnly 分级**：此前排除的 33 条 UI 能力（文件对话框/剪贴板/读写文件/长图渲染与拼接、证书安装/防火墙规则/移动端配对与 ADB 装 CA/改昵称、启动窗、UI 设置/快捷键保存、工程打开/新建/保存/另存/固定配置/最近工程/模板预览/peek、CLI 自身设置与 token）全部纳入能力表并标记 `localOnly: true`——本机回环完整可用，远程 token 调用一律 403 `local_only`（审计记录）；`save_cli_settings`/`generate_cli_token` 经控制面调用时异步重启监听避免自锁。`watch` 现转发全部 30 个应用事件（补齐 `network:credentialsRequired`、`network:configChanged`、插件 3 个、`request:updated`、`replay:streamChunk/End`、`project:statusChanged`），旧浏览器调试桥仍保持 21 个事件与 132 条只读白名单。修正能力示例（`upsert_filter_script` 的 `updatedAt`、`test_mock_script` 的 `MockRequest/MockResponse`、`session_export_tab_yaml` 示例页签）；新增 `doc/ai/CLI能力对账.md`（UI↔CLI 全量对账矩阵与 217 条实测记录，另含交互凭据、拦截改包、远程拒绝等端到端结果）。
  - **审计与设置页**：每次控制面调用写 tracing target `cli_audit`（命令、来源 IP、本地/远程、成功/失败、错误码、耗时，不记录参数与 token）；设置页新增「CLI 接入」（运行状态/监听地址/端口/启用开关/远程开关/token 掩码·复制·生成重置/示例命令），保存立即重启监听、绑定失败回滚旧配置。
  - **契约**：IPC 新增 `get_cli_settings` / `save_cli_settings` / `generate_cli_token` / `get_cli_token`（共 217 命令，仅本地 Tauri）；`web_debug` 移除 `#[cfg(debug_assertions)]` 变为 release 也编译的运行时受控服务，新增 `/capabilities`；`dingdong-cli` 输出 JSON + 退出码（0/1/2/3/4），全局 `--endpoint/-e`、`--token`、`--token-file`、`--pretty`、`--timeout-ms`、`--bootstrap`，提供 `doctor/info/invoke/commands/schema/watch/requests/proxy/intercept/replay/site/scope/pipeline` 等子命令。
  - 三个靶场仓库（dingdong-pipeline-range / dingdong-perf-shop / dingdong-mobile-range）同步接入统一 `/cli/v1/status|invoke` 控制面、`DINGDONG_CLI*` 配置与启动参数、dev 默认开/prod 默认关、回环免 token/远程 token 鉴权、调用审计与请求记录环；流水线靶场 `/mcp` 同策略保护，Web 控制台业务端点不受开关影响。
  - 新增 `doc/使用/CLI.md`；同步 `AGENTS.md`、`doc/ai/{IPC契约,CLI能力对账,后端模块,数据与配置,构建测试与门禁,前端模块,功能状态,项目概览}.md`、`doc/开发/快速开始.md`、`doc/使用/{设置,README,常见问题}.md` 等文档。
- **移动端 CLI 控制服务与宿主端 `dingdong-mobile-cli`**：App 内嵌 HTTP 控制服务（默认端口 `17893`：`/cli/v1/status|invoke` + `/capabilities`，**51** 条命令含 9 条 `localOnly`：`cli_settings_get/save`、`generate_cli_token`、`get_cli_token`、`copy_cli_token`、`logs_export_device`、`logs_copy_entry`、`schemes_export_device`、`ca_copy_fingerprint`）；底部新增「设置」页面的 CLI 控制区（服务状态/开关/端口/局域网开关/token 生成·复制·重置/使用示例），debug/profile 构建默认开启（仅回环，ADB 转发免 token）、release 构建默认关闭并可在设置页显式开启；局域网远程需开启远程开关并配置 ≥16 字符 Bearer token（常量时间比较），拒绝带 `Origin` 请求，请求体上限 8 MiB，控制命令与拒绝写诊断日志 `source=cli`；新增 VPN 授权查询/请求通道（首次授权人工确认兜底）；新增二维码图片解码（等价相册识别）与设备侧日志导出/单条复制、分流方案下载/分享、CA 指纹/token 复制命令；宿主端 `src/mobile/tools/cli/` 纯 Go 标准库单二进制 `dingdong-mobile-cli`（ADB 转发/局域网 endpoint 双通道、`install` 装 APK+启动+控制面探活、`doctor --deep`、`connect/disconnect`、`routing/schemes/ca/logs/cli-settings`、`qr decode-image`、`invoke/commands/schema`）；Pixel 4 真机 **51/51** 命令逐条验收（含 VPN 真实流量、系统分享/证书安装界面、下载落盘、9 条 localOnly 远程 403、release 默认关闭与设置页开启），完整 UI↔CLI 对账见 `src/mobile/CLI能力对账.md`。

### Changed

- **发布流程 CLI 补齐**：`.github/workflows/release.yml` 新增 `mobile-cli` job（`gofmt`/`go vet`/`go test` + 四平台交叉编译），Release 新增 `Dingdong-<tag>-mobile-cli-{linux-amd64,windows-x64.exe,macos-amd64,macos-arm64}` 资产，并与桌面端 `dingdong-cli` 三平台资产统一在 Release Notes「CLI 客户端产物」说明中列出；`src/mobile/tools/cli/build.sh` 默认构建四平台；`tools/perf-shop` 发布归档附带 `CLI.md`、`README-RUN.md` 新增 CLI 章节，主仓 `range-linux` 执行 perf-shop prod 二进制 CLI 冒烟（默认 `403 cli_disabled` → `--cli on` 后可用）；`dingdong-pipeline-range` / `dingdong-mobile-range` 发布流水线补充生产包 CLI 冒烟与 Release Notes CLI 说明（随各自预览版发布）。

## [1.49.0] - 2026-12-26

### Added

- **移动端（dingdong-mobile）新特性批次**：局域网自动发现与 6 位随机配对码（桌面端「手机连接 → 局域网配对」页签生成 6 位码并广播 UDP 17892，支持受限广播 + /24 定向广播与界面/倒计时/已配对设备展示；手机自动发现、输码配对，120s 有效 / 最多 5 次 / 常量时间比较 / 单次使用，配对成功自动写入历史并复用统一 CA 校验与连接流程）；历史连接主机统一与一键复用（扫码/相册/手输/局域网配对统一入历史、最近使用置顶、手动添加与编辑桌面主机、中文输入法全角句号归一化、设为当前配置与「当前配置」徽标）；诊断日志中心（应用事件持久化 + 内核日志 `info` 级别与每次隧道启动前归档、关键词/级别/来源/时间组合过滤与自动换行芯片、跟随最新、日志详情与复制、AI 友好 Markdown 诊断包：元信息/当前状态/错误摘要/应用与内核日志/筛选条件/隐私说明，支持仅当前筛选结果、分享/复制/保存下载）；按 App 分流（全部/仅所选/排除所选三种模式、启动器应用列表、VpnService allow/disallow 名单生效）；断线自动重连（2s/5s/10s 退避最多 3 次，手动断开/关闭开关/通知栏断开不触发重连）与前台通知增强（host:port、运行时长、上下行流量 3s 刷新与「断开」动作）；证书缓存管理（缓存 CA 列表/单条删除/清空，不影响系统已安装证书）；状态栏通知图标改为单色矢量铃铛 `ic_stat_dingdong`；窄屏/1.3x 字号 UI 适配与多处交互细节修整。
- **全局日期时间格式设置**（ui.yaml v5 新增 `datetime`）：`auto`（默认）按系统时区与地区自动切换当地惯用格式，`manual` 固定自定义模板（占位符 `YYYY YY MM DD HH hh mm ss SSS SSSS A a`，支持中文格式）；全站日期时间显示与全部导出/另存为默认文件名统一走本机时区与该格式（`stores/datetimeFormat` 统一内核，`dingdong-<名>-<时间戳>.<扩展名>` 文件名约定）；设置 → 用户界面 → 显示与语言提供 6 国预设 + 自定义模板 + 实时预览 + 非法模板即时校验。
- **报文查看器扩展能力**：正文右键菜单新增编解码（编码/解码 × Base64/URL/HTML 实体/Unicode/Hex，作用于选区文本）与 JSON/XML 路径筛选弹窗（JSONPath/XPath 表达式求值复制），覆盖代理正文面板与重放器请求报文；Pretty 视图 Header「时间本地化」的格式跟随全局日期时间设置。
- **美化树形视图解锁**（dingdong-ui `prettyReadonly` prop）：美化页签在可编辑面板同样渲染只读树形视图（Header/Body 整体折叠、低价值头隐藏、时间本地化、JSON 折叠树），编辑走原始视图。
- **启动动画（含匹配 BGM 与专属启动成功单音）**：应用冷启动时播放约 14.5–15.5 秒过场动画（硬上限 30 秒），期间并行完成后台初始化（快捷键/工程/代理/目标域/插件）；三套成套风格——现代酷炫（默认）/ 优雅气质 / 可爱调皮——视觉动效、纯 Web Audio 实时合成 BGM（116/76/132 BPM）与启动成功单音一一匹配；默认开启，设置 → 用户界面 → 显示与语言可关闭、切风格、预览动画与试听成功音；与「启动成功提示音」互斥（开启其一自动关闭另一，ui.yaml v4 迁移旧文件同开态）；点击或 Esc 随时跳过，支持静音。冷启动走真正透明无边框独立启动窗（`splash`，960×580，跳过任务栏/置顶/无阴影），主窗后台隐藏初始化、经 `startup:init-progress` 事件同步真实任务进度，完成/跳过后播专属单音并揭示主窗（31 秒看门狗兜底）；设置页预览同款透明悬浮舞台直接浮于界面上方；三套破界异形 SVG 插画（机械探针扫描 / 墨夜金钟悬摆 / 潮玩铃铛蹦跳）+ 透明 Canvas 60fps 粒子特效层，随节奏阶段推进；IPC +3 命令（`finish_startup_splash`/`get_startup_init_state`/`notify_startup_init_state`）+2 事件（`startup:init-progress`/`startup:splash-finished`），调试桥只读放行 `get_startup_init_state`。

### Changed

- **并发测试（hammer）换装库组件**：请求报文编辑器与 Go 脚本编辑器改为库 `GCodeEditor`（http/go 高亮、查找替换、撤销重做、折叠、编码），结果详情弹窗改为库 `GHttpMessageViewer`（双页签、原始/美化/hex/渲染、搜索、复制/下载带时间戳、PNG 截图标注，弹窗升 xlarge）。
- **全模块自写组件清退**：Mock/过滤脚本 Go 编辑器、编解码输入与输出（hexdump 文本→库 `GHttpHexView`、JWT→JSON 高亮编辑）、代理自动化试算样本与对照、流水线试算结果（查看器单栏）与 debug 探针 body（只读高亮）、会话报文解析/更新弹窗、拦截 WS 文本帧编辑器、权限测试载荷与 API 试算输入框，全部换装库组件。
- **Linux 文本渲染统一**：启动时设置 `WEBKIT_DISABLE_COMPOSITING_MODE=1`（仅 Linux、外部未显式设置时不覆盖），消除 WebKitGTK GPU 合成路径下滚动层/透明背景文本加粗类渲染跳变。
- **前端 UI 全量迁移到 dingdong-ui 0.10.6**：业务组件统一深路径导入 `dingdong-ui/components/<域>/<组件>.vue`；删除旧本地组件 fork `src/frontend/src/components/ui`（仅保留 `ui/icon/*` 图标兼容转发层），应用专属 `GEmptyAction`/`GMultiSelect` 移至 `components/common/ui/`。
- **报文查看器换库**：`HttpMessageViewer`/`HttpMessageSection` 改为库 `GHttpMessageViewer`/`GHttpMessagePanel`/`GHttpMessageToolbar` 的应用适配层（`components/repeater/composables/{viewerAdapters,useViewerAdapter,useSectionAdapter,useViewerExport}.ts`），提供按侧视图/编辑回写、keepAlive、手动流水线动态页签与横幅、contextMenu 策略、字体设置、解码徽标、发送目标与导出截图；WebSocket 帧详情改用库 `GHttpRawView`/`GHttpHexView`/`GHttpMessageSearchBar` 与本地搜索辅助；删除自研 `views/http/`（原始/美化/十六进制/渲染视图与 CodeMirror 编辑器），仅保留共享语法高亮 `utils/httpEditor/`（并发测试编辑器与完整长图截图）并在 `styles/theme.css` 映射 `--g-http-tok-*` 到 `--dd-tok-*`。
- **重复 UI 收拢**：原生 `<select>`→`GSelect`（12 处，自绘弹层修 WebKitGTK）；`PipelineGraphSearch`→`GSearchInput`；`ProxyModule`/`TargetModule` v-show→`GViewStack/GViewStackItem`；分栏统一 `AppSplitter`/`RepeaterSplitLayout`（库 GSplitter，旧 `dingdong_*_layout` 首次自动迁移为 `dingdong_split:<module>:left|top`）；简单配置表迁 `GDataTable`（settings/network 4 卡、proxyAuto 3 表、InterceptRuleTable、DefaultFieldsTable，复杂表保留）；`useToast`/GToast 改用库；虚拟列表/确认框统一库组件；移除未使用依赖 `split.js`。
- 库 0.10.0 回迁主应用生产能力：`GSelect` 自绘弹层、`GModal` draggable/resizable/maximizable/zIndex、`GTable` activeRowKey/受控排序/sortValue/row-click 事件与守卫、`GNumberInput stepOnly`、`GCodeEditor fill`；新增 `GHttpHexView`（列头/选区/单字节编辑/字节搜索/小地图/虚拟行）与 `GHttpRenderView`（HTML 清理预览/媒体/源码/缩放/gzip 解压）与查看器扩展 API；库样式主题变量化（不再写死主题 hex/移除局部暗块）。
- 清理死代码：`PositionedConfirmDialog`/`ColorMarkDialog`/`NoteEditDialog`/`NoteEditPopup`/`DraggablePanel`/`SimplePanel`/`usePanelDrag`/`useLayoutResize`/`useVirtualRows`(×2)/`ConfirmDialog`/`components/views/http/`/`HttpMessageSectionHeader`/`HttpMessageToolsPanel`/`HttpMessageFindBar`/`useMessageTools`/`messageHeaderTargets`/`usePaneSplit` 等。
- 构建：Vite `chunkSizeWarningLimit` 调至 4200（桌面单 chunk 全内嵌，实际约 3.9MB，原 2600 阈值在 1.48.0 已持续告警）。

### Fixed

- **代理抓包协议修复（经 dingdong-mobile-range 真机靶场验证）**：SSE（`text/event-stream`）无需命中流式规则即实时 tee 转发，客户端提前断开时已流出部分照常落库；WebSocket 关闭握手手动转发 Close 后驱动本地 Close 回复发送（客户端干净收到关闭回包，不再 EOF 异常）；WebSocket Ping/Pong 去重——Ping 端到端转发并捕获，抑制与本地自动 Pong 重复的对端 Pong 二次转发（每个 Ping 线上恰回 1 个 Pong，DB 中双向 Ping/Pong 帧完整）。
- 自动识别的 SSE 不套用 Open-ended 空闲超时（默认 10s 会静默截断心跳稀疏或首包较慢的 SSE）；显式命中流式规则/高级 Scope 的响应仍按 Open-ended 空闲超时终止。
- WebSocket 会话收尾幂等：双向 Close 不再重复落库或重复发 `websocket:sessionClosed`（修复状态栏活跃会话数重复扣减、错误终结事件被后续 `closed` 事件改写）；并清理 Ping 去重表的会话残留。
- 日期时间显示全部改本机时区与中文惯用格式（修复 UTC 0 时区显示问题，表格导出时间列补毫秒）。
- 报文 method/status 语法令牌字重归一 400（修复库默认 600 在 WebKitGTK 下状态行「突然加粗」）。
- 代理自动化「响应修改」页签开关列表末行被裁切（页签根容器补滚动约束）。
- 行号书签标记图标与行号基线对齐（图标 11→10px 并对齐数字光学中心）。
- 代理自动化试算左右对照框不等高（GCodeEditor 默认 autoResize 顶掉固定高度，改 `fill` + 关闭 autoResize）。
- 重放报文编辑器无法输入请求头字段：逐键校验遇中间态非法（行内尚无冒号/分隔空行未就绪）时高亮层回滚渲染存储内容，与透明编辑层错位致输入不可见且告警不断；新增编辑草稿机制——非法中间态草稿顶替展示（输入不丢、横幅照常提示），合法后清草稿落库，切换报文条目丢弃草稿。
- 报文逐行复制按钮钉回行号槽（撤回 dingdong-ui 0.16.0 的行尾右缘化）：Raw/Pretty 恢复行号槽悬停复制（行悬停行号淡出、按钮淡入覆盖原位），Hex/Binary 恢复偏移/地址列内悬停复制；软换行折行时按钮锚定首行行号高度，不再掉到折行块中部（dingdong-ui 0.16.1/0.16.2）。
- 十六进制小地图（dingdong-ui 0.10.1）：内容块按真实行数等比占高（每行 1px、下限 24px，长报文才压缩铺满），短报文不再拉伸成整列密集条纹；视口滑块改为在内容块内按可见比例显示与拖拽，定位与滚动区一致。
- 美化（dingdong-ui 0.10.2）：HTML/宽松标记严格 XML 解析失败时按标签边界换行降级，不再「美化无效果」；编辑态同样展示格式化文本。
- 软换行（dingdong-ui 0.10.2）：`wordWrap` 在编辑态同样生效（高亮层与透明 textarea 同格叠放对齐换行），非编辑态修复行容器 `max-content` 导致的不换行。
- 视图菜单去重（dingdong-ui 0.10.3）：宿主提供字体设置弹窗入口时隐藏内置 12–18px 字号档位，避免与「字体设置」弹窗重复。
- 美化头/体间隔（dingdong-ui 0.10.4）：美化视图（原始/美化切换后的美化页签）在报文头与 body 之间保留一个空行（与原始报文及旧实现一致），编辑态同步带空行。
- 十六进制列头（dingdong-ui 0.10.5）：列头序号改为两位十六进制 `00`–`0F`，与下方字节列对齐。
- 行号悬停复制（dingdong-ui 0.10.6）：原始/美化编辑态（含软换行）同样支持行号悬停复制当前行；十六进制视图行号槽新增悬停复制当前行（地址 + hex + ASCII）。

### Removed

- 自写 `GoCodeEditor.vue` 与 `goCompletion.ts`（Go 自动补全随之一并移除，库编辑器暂无补全能力）。
- 假 `MonacoEditor.vue`（名义 Monaco、实为裸 textarea 封装，编解码输入已换库编辑器）。

## [1.48.0] - 2026-12-22

### Added

- **WebSocket 历史页重放式改版**：改为「左上会话列表 / 左下所选会话消息帧 / 右侧帧详情」三栏布局
  （复用重放器可拖拽布局，比例按 `dingdong_websocket_layout` 记忆）；会话列表支持按 URL/主机/路径
  搜索、状态/帧数/开始时间与刷新/清空；消息帧列表按方向（全部/发送 →/接收 ←）与类型
  （TEXT/BINARY/PING/PONG/CLOSE）过滤、50/100/200/500 分页，实时帧仅在所选会话首页去重前插；
  移除跨会话扁平帧表与旧三态页面布局切换（代理页签栏页面布局切换仅保留 HTTP 历史）。
- **WebSocket 历史会话/消息帧全字段排序**：两表表头点击三态排序（升序→降序→恢复默认顺序），
  会话按 `#/URL/状态/帧数/开始时间` 本地排序；消息帧按 `#/方向/类型/长度/时间/标记` 整会话排序
  （`list_websocket_frame_feed` 新增 `sort/order` 白名单 SQL：`id/direction/type/size/timestamp/flags`，
  默认 `id DESC`；时间用 `julianday` 归一化，标记按标记数量，并列以 `id` 倒序兜底）；排序状态
  持久化 `websocket.sessions.sort` / `websocket.frames.sort`；自定义帧排序激活时不向首页前插实时帧。
- **重放目标与重放历史全字段排序**：两表表头三态排序（升→降→默认顺序），按列类型比较并分别持久化
  `repeater.original.sort` / `repeater.history.sort`；重放历史接入 `GTable` 受控排序
  （`sortKey/sortOrder` + 列 `sortValue`），排序列被隐藏或列配置重置时自动清除排序。
- **重放目标「显示序号」稳定编号与默认最新置顶**：显示序号按条目发送到重放时刻
  （`repeater-<ms>-…` 单调创建时间）稳定编号，默认按显示序号降序（最新发送目标在最上面且序号最大）；
  条目创建时间戳同毫秒内单调递增、批量发送在等待详情前按顺序生成 id；持久化加载/inbox 合并按创建
  时间归一排序（旧乱序状态自动修正），inbox 消费后清空防止已删除目标重挂复活；「显示序号」
  「数据序号」表头简写为 `#` / `数序`（英文 `Seq`），悬停显示完整字段名；重放模块重挂后按持久化
  选中 id 自动重建右侧详情并保留目标勾选高亮。
- **跨模块切换保留选中与视图状态**：离开模块后再返回时恢复选中行高亮/勾选与详情（仅当前会话内存），
  覆盖 HTTP 历史（选中行/详情/勾选/分页/排序）、拦截队列选中条目、流量日志（选中行/详情/勾选/
  分页/排序/布局/子页签）、目标域与站点地图（页签、Scope 选中规则、站点地图选中节点按 key 重载
  请求列表）、重放（详情重建与目标勾选）、权限测试（页签与 API 规则选中行）、会话管理（页签与
  选中会话）、并发测试（结果详情行/过滤/排序/模板选择、问题日志侧窗）；数据被删除/清空时自动
  清理失效选中（设置模块不在本次范围）。

### Changed

- 重放目标列表默认顺序改为显示序号降序（最新发送目标置顶），取消排序后回到该默认顺序；按搜索
  条件筛选或按其他列排序时显示序号保持稳定不重新编号。
- 十六进制报文视图改为虚拟滚动：仅渲染视口附近行并用上下占位保持滚动高度，搜索命中跨行定位、
  字节选区/双击编辑与小地图联动保持可用；十六进制/ASCII 搜索文本改为按需懒构建。
- 大报文详情载荷只解码一次并缓存复用，可打印判定改为快速字符码扫描；超过 20 万字符的超长单行
  文本自动关闭软换行，避免 CodeMirror 折行卡顿。
- WebSocket / HTTP 历史 / 流量日志 / 重放布局分栏拖拽统一改用基线 + delta 算法（按下记录基线、
  越界钳制），修复把累计 delta 反复叠加导致越拖越快、越界卡死，以及 `document.querySelector`
  命中隐藏 HTTP 面板导致比例为 Infinity/NaN 拖不动的问题；`ResizableSplitter` 加固触摸/失焦收尾。

### Fixed

- 修复大帧（1 MiB / 1.2 MB 截断二进制等）与 1.5 MB 文本帧打开长时间卡死的问题：十六进制视图
  按视口虚拟滚动，小地图按画布高度均匀铺满全部报文行，视口位置与真实滚动位置一致（滑块不再
  看似到底但报文仍有内容）；滚动/小地图导航/搜索定位正常。
- 修复重放模块重放目标因持久化/inbox 合并导致数组顺序错乱、显示序号与发送先后不一致、最新目标
  不在顶部的问题；显示序号只跟发送顺序有关，与数据序号无关。
- 修复 HTTP 历史选中行后切换模块再返回选中对象与背景高亮丢失的问题，并补齐拦截、流量日志、
  目标域/站点地图、重放、权限测试、会话管理、并发测试的同类跨模块选中态保留。

## [1.47.0] - 2026-12-22

### Added

- **高级过滤「匹配配置」模式**：高级过滤弹窗新增第三个互斥页签「匹配配置」，支持简洁 6 列文本规则
  （协议、主机、端口、位置类型、表达式类型、表达式；`#` 注释、空/`*` 通配、`type:field` 精确定位
  query/header/json/xml/form、keyword/regex 修饰符、单元素行按 path 包含）与 YAML 规则；
  规则间 OR、条件间 AND，编译前归一化去重，非法规则返回带行号错误；编辑器支持导入、导出当前文本、
  导出模板与语言切换模板本地化，应用前显示规则数并以后端预校验为准。新增
  `validate_filter_match_config` IPC（`filter_requests` 接受 `match` 配置，与 Go 脚本模式互斥，
  仅正文相关位置读取请求 body）。
- **筛选条件多选**：新增通用 `GMultiSelect` 组件，HTTP 历史与流量日志的快速过滤及高级过滤支持
  方法、状态码分组多选；重放页原请求列表与重放历史同样支持方法多选，筛选 chips 与计数同步。
- **重放序号与历史列配置**：重放页原请求列表显示按行递增的「显示序号」，「数据序号」独立展示发送序号；
  重放历史补全成功、响应大小、错误信息列，并新增「列显示配置」弹窗（显隐/顺序/显示模式/重置）
  且刷新后保留。
- **系统 WebView 右键菜单开关**：设置 →「显示与语言」新增「系统 WebView 右键菜单」开关（默认关闭），
  关闭时全应用禁用 WebView 原生右键菜单（刷新、另存为、打印等），仅保留应用自绘右键菜单；
  保存即时生效，旧配置文件缺字段按关闭加载。配置持久化于 `config/ui.yaml` 的 `nativeContextMenu`
  （additive 字段，无需版本迁移）。

### Changed

- 高级过滤弹窗「过滤设置」重排为快速筛选、请求与响应、MIME 与扩展名、备注/颜色/监听分组，
  并突出「高级报文内容搜索」的后台计算与进度说明；「来源」过滤仅保留在流量日志，HTTP 历史打开
  弹窗时清空遗留来源值。
- 请求列表选中行改为持久高亮：`GTable` 新增 `activeRowKey` 与主题变量
  `--c-selected-row-bg`/`--c-selected-row-fg`（亮色深琥珀、暗色墨夜金钟），鼠标移开或悬停其他行
  仍保持当前行高亮，行内按钮/输入/链接点击不误触发选中。
- **升级自研依赖库并全量迁移第三方图标**：`dingdong-ui` 0.8.0 → 0.9.1、`dingdong-icons` 0.1.0 → 0.5.0（365 个 `dd-*` 图标 / 10 组；`DdIcon` 新增 `accent` prop，新增 `ddIconComponent` 选项与 `ddMonoIconComponent`）。主应用前端 198 个文件 / 159 个 `Ri*` 图标全部迁移为 `dd-*`（兼容目录 `components/ui/icon/ddCompatIcons.ts`：混合图标保留品牌点缀，16 个纯点缀图标与语义状态图标单色跟随 `currentColor`，默认 24px 对齐 RemixIcon）；`dingdong-icons` 内部 `feedbackIconMap` 全改 `dd-*`、`fasIconMap` 83/91 改 `dd-*`；`dingdong-ui` 组件/测试/展示站与主应用业务代码不再直接导入 `@remixicon/vue`。
- 设置侧栏 `ri-*` 图标键迁移为 `dd-*`；删除死代码 `src/frontend/src/utils/iconUtils.ts`；`scripts/check-icons.mjs` 名称清单扩展为 10 组并重新生成 `src/frontend/icon-preview.html`。
- 文档同步：重写 [`doc/ai/图标体系.md`](doc/ai/图标体系.md)，新增 [`doc/ai/图标缺口清单.md`](doc/ai/图标缺口清单.md)（主应用生产/测试零缺口；登记 `fasIconMap` 8 条 RemixIcon 兜底与展示站 18 个无等价图标）。

### Fixed

- 修复报文「渲染」标签页把含中文等非 ASCII 字符的合法 UTF-8 响应（如 `text/html; charset=utf-8`）误判为二进制并显示 `[JavaScript/ASPX文件显示异常]` 错误块的问题；「美化」与复制原始报文复用同一解压判定，一并修复（二进制判定改为仅统计控制字符与 U+FFFD 替换符占比，非 ASCII 可打印文本不再计入）。
- HTML 渲染预览移除 `<script>` 脚本块（安全清理）时在预览区显示提示条（如「已移除 5 个脚本（安全清理），脚本驱动或默认隐藏的页面可能显示空白」），让脚本驱动页面的空白预览可解释。
- 修复设置页下拉选择在 WebKitGTK 下点击即收的问题：`GSelect` 改为自绘下拉弹层并支持键盘导航。
- 修复复制/导出类动作内容不完整的问题：列表行不含正文与响应体，右键「复制为 cURL」现在会先按 id 补全详情并输出可直接重放的完整命令（全部请求头 + `--data-raw` 请求体，传输层帧头由 curl 计算，二进制体走 base64 管道）；「复制为 Python」「复制为 JSON」「复制完整请求」「复制/下载 HTTP 原始报文」同步补全详情；「复制为 URL/cURL」补全协议前缀（如 `test.com/test.html` → `http://test.com/test.html`），Python 代码支持任意方法的请求体与安全转义。
- 修复「发送到攻击」「发送到 Mock」从历史列表发送时因详情判定条件失准而丢失请求/响应正文的问题。
- 修复鼠标在表格中上下移动/切换选中数据行时的闪屏与浏览历史报文时的整页抖动：`GTable` 行渲染改单次计算 key/高亮/颜色，移除每行每渲染 `console.log` 整条记录的调试日志与整行「颜色: … CSS: …」原生 tooltip（原鼠标逐行移动时反复弹出/收起）及右键整条记录日志；请求捕获/响应更新与流量日志事件合批（150ms / 120ms）并改为 O(n) 合并，消除抓包期间 20Hz 全量重建与逐事件排序；请求历史先拉详情再一次性落展示（HTTP 历史与报文详情弹窗不再先渲染行数据再整篇替换，同时恢复 JSON 响应默认「美化」模式），快速连选丢弃过期详情响应；重放器选中不再深度遍历全量状态；状态栏心电图移除逐帧 `drop-shadow` 滤镜、统计数字固定最小列宽。
- 修复浏览历史报文时的二次重绘：原始/美化/手动流水线共用同一 CodeMirror 编辑器实例（相邻行默认模式切换不再销毁重建）、内容改为 computed 缓存不在每次重渲染重新拼接；程序化整篇同步在同一更新内重算语法高亮（不再 150ms 后二次全篇 tokenize 并 `dispatch`），搜索高亮无变化不再多余 dispatch、空查询不重复触发搜索 watch。
- 修复流水线 `fileWrite` 节点追加模式偶发读到旧内容：`tokio::fs::File::write_all` 仅把数据交给后台阻塞写，补 `flush().await` 等待落盘完成后再返回（消除并发读/连续追加的竞态与单测偶发失败）。

## [1.46.0] - 2026-12-20

### Added

- **流水线（pipeline）模块**：底部工具栏新增【流水线】入口（默认隐藏，可在设置中显示），
  Node-RED 式节点图画布（vue-flow，分类节点面板/搜索/缩放/小地图/右键菜单/快捷键/撤销重做/
  三页签右栏），支持 5 个自动生命周期钩子与 `manual` 手动执行钩子、图方向（请求/响应/双向）、
  `hookIn`/`hookOut` 边界锚点与幂等迁移；内置编解码（Base64/Hex/URL/HTML/Unicode/gzip/zlib/
  deflate/brotli/zstd）、AES/SM4/RSA/SM2 加解密、SM3/MD5/SHA 摘要、Go 脚本节点、inject 注入、
  debug 探针与文本/JSON/XML/YAML/CSV/HTML 解析、序列拆分合并、HTTP 请求/响应改写、执行命令、
  文件读写、延迟/触发/时间窗口/分支/过滤/改写/范围映射/模板等 24 个扩展节点；双轨语义
  （线上密文直通 / 展示副本解密），图级原子 fail-open，单图/整份 YAML 导入导出。
- **手动流水线与绑定重放**：手动图不接入自动链路、不受全局开关与启用互斥限制；报文列表
  行右键与只读查看器正文右键可对请求/响应直接运行手动图（恰好一张启用图时直跑，否则弹图
  选择框），只读查看器动态追加只读「流水线」页签展示合成明文并带结果横幅；支持将明文
  「发送到重放」并绑定加密图，重放器绑定条可更换/解除绑定；绑定重放严格 fail-closed
  （加密成功前任何失败不发出网络请求、不落明文、返回 `MANUAL_PIPELINE_BLOCKED:` 前缀），
  流式路由/`bodyDecoded`/非重放通道直接拒绝，重放历史对绑定条目隐藏 Mock/并发测试入口。
- **手动流水线激活模式**：新增 `manualActivation`（互斥激活/多选激活，缺省多选兼容旧配置），
  流水线侧栏「手动执行」分组与设置页共享同一份 `pipeline.yaml`；互斥模式启用新图自动停用
  其余手动图，多选模式可同时启用多张；右键菜单统一为 `RequestContextMenu` 的完整/查看器
  精简双模式。

### Changed

- 图标体系收敛至独立包 `dingdong-icons@0.1.0`：删除主仓本地 124 个 SVG 副本与
  `import.meta.glob` 注册表，`@/components/ui/icon` 与 `@/utils/fasIconMap` 改为兼容转发；
  `--dd-icon-accent` 映射主题 `--c-amber-500`，亮/暗主题点缀色保持不变；补入 `fas fa-pen` /
  `fas fa-paste` 映射。
- `scripts/check-icons.mjs` 改为消费方契约校验（dingdong-icons 清单与线实配对、后端
  `UI_ICONS` 三方一致、前端源码 `dd-*` 字面量引用校验），继续生成 `icon-preview.html`。
- `dingdong-ui` 由本地 `vendor/dingdong-ui-0.6.0.tgz` 升级为 npm 固定版本 `0.8.0`，
  移除旧 vendor tarball。

### Fixed

- 绑定重放：no-op 判定改为实际对比 url/headers/body（拒绝同值改写），改写 URL 无法解析时
  阻止发送；重放器更换/解除绑定后清除本地阻止提示。
- 代理双轨：响应 preSend 仅配置发送前图（无展示图）时不再跳过；发送前图删除的头同步从
  线上移除、响应状态码写回；请求/响应展示副本在后续规则/插件/会话/环境改写正文后不再
  存入脱节旧副本；拦截仅改头/URL 时以展示明文正文为基准再重加密。
- 流水线安全与稳定性：解压输出 8 MiB 上限、JSON/YAML many 帧数与字节上限、function 序列
  1000 帧上限、fileWrite 唯一临时文件并清理失败残留、拓扑排序拒绝重复节点 ID；互斥激活
  模式导入启用手动图正确顶替既有图。
- 前端：设置页切换互斥激活自动停用多余启用手动图且不复制项目级覆盖（项目覆盖时提示），
  设置包导入刷新流水线入口显隐与配置；写引用选择变量但未填名称时保持变量模式；仅选中连线
  时不再误删旧选中节点；试算大正文改用分块 Base64；重放历史「再次重放」与行选中绑定快照
  一致；报文列表右键直跑手动图前先选中该行；补全 HTTP 入口方向文案。

## [1.45.0] - 2026-12-20

### Added

- **环境变量模块**（对标 Burp 插件 burp-environment）：底部【会话管理】右侧新增独立
  【环境变量】入口（`dd-environment`），支持简洁模式与高级模式双模式，数据分别保存、
  互不覆盖，可随时切换——简洁模式为单张扁平变量表（默认模式）；高级模式提供类似
  Postman 的多个命名环境集合（下拉切换当前环境、新建/重命名/删除，至少保留 1 个
  环境），同一变量名可在不同环境取不同值。
- 变量支持启用开关、类型标注（通用/文本/数字）、当前值/默认值、持久化开关、描述与
  上移/下移/编辑/删除；自动更新 8 种类型：不自动更新、UUID、毫秒时间戳、时间戳 SHA-1、
  随机数字、随机小写字母、任意精度十进制自增（`007`→`8`、`-1`→`0`、`-0.5`→`0.5`）
  与 Go 脚本。自增数字配合持久化开启时递增后的新值写回配置文件，关闭时为临时值仅存
  后端内存。
- **Go 脚本自动更新**：签名 `func generate(v *EnvVar) (string, error)`，Go 标准库
  白名单（`GOPROXY=off` / `GOTOOLCHAIN=local`），源码 ≤128 KiB、10s 超时、stdout
  ≤4 MiB、返回值 ≤1 MiB，panic 连同堆栈返回；按源码哈希缓存在
  `config/environment-script-cache/`；编辑弹窗内提供「测试脚本」（烧瓶图标）以当前
  表单字段试运行，结果不落库。
- **`{{变量名}}` 替换引擎**：替换 URL 路径/查询（百分号编码，scheme/host/fragment 不变）、
  请求头（跳过 `Host`/`Content-Length`/`Transfer-Encoding`）与请求正文（按 `Content-Type`
  路由：`urlencoded` 逐对解码再编码、`multipart/form-data` 仅非文件段、其他按原始
  UTF-8，非 UTF-8 二进制跳过）；未定义或已停用变量保留字面量；同一请求内同一变量
  多处引用共享同一次生成结果。
- **替换作用范围四开关**：历史模块（默认开）、重放模块（默认开）、攻击模块（默认关）、
  权限测试（默认关）；流量日志不参与替换，WebSocket 握手不经过。代理链路先执行会话
  替换再执行环境变量替换；重放/攻击/权限测试复用重放执行内核，环境变量替换先于会话
  管理替换执行。
- 用户级/项目级作用域存储 `environment.yaml`（含明文变量的配置不进入设置包，项目级
  覆盖随 `.ddproj` 打包）；YAML 导入导出兼容参考插件 `args` 格式，按变量名与环境名
  去重跳过、不覆盖已有项，附带 `mode`/`scopes` 与高级模式环境集合；新增
  `environment_export_yaml`、`environment_import_yaml`、`environment_test_script`
  三个 IPC 命令，配置读写复用既有 scoped settings。
- 环境变量模块入口图标 `dd-environment`（线性/实心双变体，叠层环境+琥珀顶层），
  同步图标清单与评审页；新增使用文档 `doc/使用/环境变量.md`、AI 文档与功能状态条目。
- **状态栏流量心电图**：顶栏 WebSocket 统计右侧新增实时流量心电图小屏，固定深色 CRT
  底上由扫描笔原地描绘高斯 P-QRS-T 波形并带荧光余辉衰减——发送（蓝色）从左往右、
  响应（橙黄色）从右往左，无流量时保持静止平线且完全停止 `requestAnimationFrame`；
  默认开启、每 5 秒采样一次，采样间隔仅支持通过加减按钮或方向键按 0.5 秒步进调整
  （范围 1.5–15.0 秒，禁止直接键入），可在「设置 → 用户界面 → 显示与语言」关闭以
  降低开销；配置持久化于 `config/ui.yaml` 的 `trafficMonitor.{enabled,intervalMs}`
  （旧配置缺字段自动按默认值加载，导入设置包后即时生效）。

### Fixed

- 权限测试 API 规则 XPath 表达式提示中的 `//api/@path` 触发 vue-i18n 链接语法编译
  错误，改为转义写法；新增 locale 全量消息模板编译守卫单测覆盖双语言词典。
- `GNumberInput` 带前后缀插槽时后缀文字与 `+/-` 步进按钮绝对定位重叠，改为 `--framed`
  弹性排布（不影响无前后缀用法），并新增 `stepOnly` 仅步进模式。

## [1.44.0] - 2026-12-17

### Added

- **文本长图截图后端渲染**：报文「完整长图」在文本视图下改由 Rust 后端以内置 Sarasa 等宽
  字体直接栅格化并流式写 PNG（新增 `render_text_shot_file` / `render_text_shot_clipboard`
  命令，`src/backend/src/text_shot/`，`ab_glyph` 排版 + `png` 分带流式编码，支持语法高亮
  配色、行号、软换行、换行符标记与 2 倍缩放），不再受 WebView canvas/SVG 尺寸上限与大图
  IPC 传输制约，数百条 JSON/XML 报文完整落图不截断；超限文档（2 万行 / 10 万显示行 /
  8 MiB 文本）按 1.2 亿像素预算自动降采样，预算不足时提示改用下载。前端保留 Canvas2D
  分块 + `stitch_png_chunks` 拼接作为浏览器调试桥兜底。
- **重放历史持久序号**：`replay_records` 新增 `seq` 列（schema v3），写入时按工程分配
  `MAX(seq)+1`，删除留空缺不重排，列表恒显示发送时的持久序号；旧库启动时自动补列并
  回填 `seq = id`，前端旧本地记录同步回填序号。

### Changed

- **报文编码识别与编辑改写**：报文解码改为按 `Content-Type` 声明 charset（GBK/GB2312
  归一为 GB18030）→ 严格 UTF-8 → GB18030 降级嗅探；文本编辑发送时若声明非 UTF-8
  charset（或未声明且字节不是合法 UTF-8）自动将 `Content-Type` 改写/追加为 `utf-8`，
  十六进制编辑保持原始字节与声明不变。

### Fixed

- 重放历史响应体中文乱码：历史条目曾用裸 `atob()` 按 Latin-1 解码 base64 响应体
  （出现 `ä¸»ä»¶` 类乱码），现统一走 charset 感知解码。
- 十六进制视图导航小地图拖拽光标由上下双向箭头（`ns-resize`）改为手掌 `grab` /
  拖拽中 `grabbing`。

## [1.43.0] - 2026-12-11

### Added

- **列表请求方法与状态码高亮开关**：设置 → 显示与语言新增「请求方法高亮」与
  「响应状态码高亮」两个独立开关（默认开启，`config/ui.yaml` 新增 `methodHighlight` /
  `statusCodeHighlight` 字段，旧配置缺字段按开启加载，保存与设置包导入即时生效）；
  作用于 HTTP 历史、拦截队列（含内联编辑器）与重放历史，关闭后徽标保留形状并统一显示
  为灰色。
- **比较器定向发送与候选拖拽重排**：「发送到比较」支持选择请求/响应报文与左/右侧，
  统一各模块发送入口；候选列表支持多选、同侧/跨侧拖拽、悬浮预览、抓取光标与边缘
  自动滚动；越权记录按目标独立编号，时间展示精确到毫秒。

## [1.42.0] - 2026-12-11

### Added

- **内置固定根 CA**：根 CA 证书与私钥改为编译期嵌入（`src/backend/assets/ca/`，ECDSA
  P-256，20 年有效期，CN=Dingdong Proxy Root CA），启动时物化到 `certs/ca.crt`、
  `ca.key`；所有安装、版本与机器共用同一张根证书，设备安装一次长期有效，手机二维码与
  证书页的 SHA-256 指纹永久稳定。
- 证书页新增「内置固定 CA」标识与升级迁移提示（旧版升级后需在各设备重装一次）。
- **报文语法高亮**：HTTP 请求行/状态行与头部、JSON/XML/HTML/CSS/JavaScript 响应体
  自动识别并高亮（HTML 内嵌 `<style>`/`<script>` 混合解析），无 HTTP 结构时按内容降级
  嗅探；基于 CodeMirror 6 lezer 解析器与共享 tokenizer（`.dd-tok-*` + CSS 变量调色板，
  亮/暗主题零重算切换），统一覆盖美化/原始视图、并发测试请求编辑器、渲染页「源码」
  视图与完整长图截图（截图固定白底浅色调色板，暗色主题不串色）；body 超 512 KiB 仅跳
  正文高亮、整文超 2 MiB 全跳。设置 → 显示与语言新增「报文语法高亮」开关
  （`config/ui.yaml` 新增 `syntaxHighlight` 字段，缺省视为开启，保存即时生效）。

### Changed

- 启动时检测到非内置根 CA（含文件不成对或损坏）先备份为 `certs/ca.crt.bak`、
  `ca.key.bak` 再以内置证书覆盖；与内置一致则复用不重写。从 1.41 及更早版本升级后，
  设备上已安装的旧根 CA 不再被信任，需重新安装一次内置证书；设备上的旧证书残留需手动
  清理。
- 底栏模块入口组默认对齐由左对齐改为居中对齐（设置页下拉与拖拽吸附仍可切换
  左/中/右，右对齐时帮助等工具按钮自动移到左侧）；`config/ui.yaml` 升级为 v3，
  旧版本落盘的左对齐在加载与设置包导入时自动迁移为居中，之后显式保存的左对齐不受影响。

### Fixed

- 移动端 root 设备扫码自动写入根 CA：系统区与用户区双写完全成功后轻提示并直接进入
  连接页（此前停留证书页需手动点「进入连接」，失败/手动重跑仍显示逐步结果对话框）。
- 报文面板文字有时加重加黑：内置 Sarasa 字体只声明 400/600/700 三档字面，
  WebKitGTK/fontconfig 对未声明的 500（font-medium）匹配平台相关、可能误选
  SemiBold；现显式把 500 别名到 Regular 字面，并把报文面板窗格头请求行、页签、
  徽章与工具组标题等 500/600 字重统一为 400，面板内文字全部渲染为正常粗细。
- 权限测试从历史列表单条右键「发送到权限测试」后基线响应只剩状态行：列表行详情
  补全守卫误用 `requestBody === undefined`（列表行恒为 `''`）导致从不拉取详情，现
  单条发送总是补拉详情，与批量路径一致（同时修复从列表发送带请求体报文丢请求体）。
- 权限测试「发送请求」：未选角色且未勾匿名时不再无提示禁用按钮，按匿名发送一次；
  异步运行结束后（`authz:finished`）自动把本次真实回放响应刷新到右侧响应面板
  （优先基线行，否则 `seq` 最小行），不覆盖请求草稿、不抢占运行期间的手动切换。
- 修复桌面端权限测试事件漏接：`EVENT_BINDERS` 缺少 `authzProgress` / `authzFinished`
  / `authzTargetsChanged` 分发导致桌面端收不到事件、发送后按钮一直卡在「取消运行」、
  进度停在 0/0（此前仅调试桥映射表有对应项）；未知事件名改为打印告警，并新增
  桥/桌面事件绑定一致性守卫测试。

### Security

- 根 CA 私钥随程序分发、所有用户共用：任何持有该私钥者都能对信任此 CA 的设备实施
  中间人攻击，请仅安装到专用的授权测试设备或浏览器，测试结束后移除信任。

## [1.41.0] - 2026-12-09

### Added

- **内置 Sarasa Mono SC 默认字体**：界面与报文全局默认改用随包分发的 Sarasa Mono SC
  1.0.44（等距更纱黑体 SC，SIL OFL 1.1，400/600/700 三档）——西文严格等宽且
  `O/o/0/1/l/I` 区分明确，中文为思源黑体字形，离线可用；桌面端经 `styles/fonts.css`
  注册 `Sarasa Mono SC Web` 并以 `--font-sans`/`--font-mono` 变量统一全库字体栈、
  全局禁用连字（原始报文 `!=`/`->` 不变形），移动端 App 经 pubspec 注册
  `SarasaMonoSC` 同款接入；`config/ui.yaml` 升级 `version=2`，旧默认字体栈
  （JetBrains Mono）仅在加载与设置包导入时迁移为内置字体，用户显式选择（含改回
  JetBrains Mono）始终保留；OFL 许可全文随安装包分发并在免责声明第三方组件段归属；
  安装包体积桌面 +约 29MB、Android 106→150MB（+44MB 实测）。

## [1.40.0] - 2026-12-09

### Added

- **关于弹窗内置协议与免责声明全文**：免责声明与许可说明区块各加「查看完整免责声明 /
  查看许可协议全文」入口，经 `LegalDocDialog` 弹窗滚动阅读；LICENSE 原样展示，免责
  声明按界面语言选中/英文并以内置 Markdown-lite 渲染（标题/引用/列表/加粗/链接，无
  v-html）；文本经 `?raw` 直读仓库根文件保持单一来源，dev 侧仅放开本仓库根到 Vite
  文件白名单，生产构建内联。
- **开源协议与法律免责声明**：仓库根新增 `LICENSE`（GNU AGPL-3.0 完整文本）与
  `DISCLAIMER.md` / `DISCLAIMER.en.md`（中文、英文各自独立的法律免责声明：授权范围、
  无担保、责任限制、第三方组件与子模块、出口管制等）；`package.json`、`Cargo.toml`
  许可证字段标记 `AGPL-3.0-only`；README 许可证章节与「关于」弹窗许可说明同步更新。
- **会话管理子页签级 YAML 导入导出**：字段管理 / 方案管理 / 默认字段三页签工具条新增
  [导入][导出]（右侧收纳）。导入为合并去重——字段定义键 `(名称,位置,表达式)`、方案键名称、
  默认字段键 `(名称,位置,表达式)` 且内置条目跳过；方案文件顶层内嵌被引用的字段定义与默认字段
  （含文件内 id），导入按内容键复用现有 id、未命中生成新 id 并重映射方案引用，悬空引用丢弃。
  导入/导出前有未保存修改先自动保存（失败即中止），结果经 toast 汇总（导入 X 项 / 跳过 Y 项），
  两个列表页空态补导入瓦片。
- **默认字段页签检索与排序**：内置/自定义两分区各自搜索过滤（名称/表达式/位置）；两张表
  四列（名称/位置/表达式/来源）全列三态排序（升序 → 降序 → 原序）；自定义分区纵向填满
  剩余高度，分区头右侧 [导入][导出]；删除自定义默认字段时同步移除方案中的引用。
- **目标域分区级导入导出**：包含/排除两分区工具条恒显示 [导出][导入]；导入弹出
  「合并（同前缀跳过） / 覆盖本分区」选择，导入规则一律重新生成 id；导出为固定 schema YAML
  （`version: "1.0"` + `kind` + `rules[]`），后端按高级控制开关校验规则合法性；原「整份
  ScopeConfig 导入」被分区导入取代。
- **会话方案可关联默认字段**：默认字段获得稳定 id（内置为 `builtin:<位置>:<表达式>`、
  自定义为 uuid），方案关联字段与字段定义等权——校验、自动解析（方案命中后按引用提取）、
  子页签 YAML 内嵌默认字段并重映射引用全链路打通。
- **方案关联字段改用 dingdong-ui GPickList 双栏**：可选栏合并字段定义 + 默认字段
  （默认字段带「默认」徽标），已选栏顺序即兜底优先级；复用组件内置双栏搜索、转移与
  上移/置顶/下移/置底控件，替代手写勾选列表与排序按钮。
- **亮/暗界面主题与底栏模块组三档对齐**：亮色（默认）/ 暗夜（墨夜金钟）双态经 CSS 变量
  调色板重映射换肤（`data-theme` 挂 documentElement，启动读取 `ui.yaml` 消除首帧闪烁）；
  顶栏太阳/月亮分段按钮与设置 → 用户界面 → 显示与语言双入口，点击即存。底栏模块入口组
  支持 left（默认）/ center / right 三档对齐，可按住模块组拖动按三分区吸附（Esc 取消），
  右对齐时帮助/关于/全屏/状态栏收放自动移到左侧；截图与 HTML/MD 报告导出恒为亮色。

### Changed

- **会话 / 权限测试 Scope / 目标域工具条重排**：导入导出靠右恒显示，主操作与搜索左排就近；
  权限测试 Scope 页签 [导入][导出] 移到面板头最右紧邻 ⓘ。
- **IPC 契约增至 187 命令 / 117 调试桥白名单**：新增 `scope_parse_rules_yaml`、
  `session_export_tab_yaml`、`session_import_tab_yaml`，移除 `load_scope_file`；
  导入类写命令不进调试桥白名单。

## [1.39.0] - 2026-12-06

### Added

- **首次交互式新手引导**：升级后所有用户启动自动看到一次 6 步引导
  （欢迎 → 启动代理 → 证书管理 → HTTP 历史 → 拦截 → 重放），遮罩只露出高亮目标
  （目标仍可点击），支持上一步/下一步/跳过/完成/Escape；引导只导航不代操作
  （不自动启动代理、安装证书、开启拦截或发请求）。完成与跳过都持久化到
  `config/ui.yaml` `onboardingCompleted`（旧配置缺字段按 false，故升级后自动补看一次）；
  帮助教程页脚新增「重看引导」可随时回放（不回写磁盘状态）；界面配置读取失败时不自动弹出，
  保存失败仅本次会话关闭并提示。
- **启动成功提示音**：主界面就绪（`projectStore.init()` 成功）后非阻塞播放一次启动音。
  `config/ui.yaml` 新增 `startupSound{enabled,preset}`（默认开、`moyeBell`；
  白名单 `moyeBell`/`clearDingdong`/`nightChime`，非法 preset 拒绝保存；
  随完整 UiSettings 自动进入设置包导出/导入/预校验/回滚）。三款均为 5.3–6.0 秒的
  舒展钟声/长尾设计，纯 Web Audio oscillator/gain 实时合成，无音频资产/依赖/CSP 变化；每个页面会话仅自动尝试一次
  （sessionStorage `dingdong.startup-sound-attempted.v1`），刷新/切工程/HMR 不重播，
  新进程可再播；自动播放被浏览器策略拦截（suspended/resume 失败）时静默跳过。
  设置 → 用户界面 → 显示与语言新增开关、预设下拉与试听（试听独立于一次标记、
  允许总开关关闭时试听、快速试听不叠音）。

## [1.38.0] - 2026-12-05

### Added

- **帮助「使用教程」弹窗**：底部工具栏「?」打开内置图文教程，7 章（快速开始 / 抓包与历史 /
  拦截 / 重放 / 攻击 / 过滤与目标域 / 更多工具）配真实界面截图，中英双语、离线可用；
  左侧章节导航 + 右侧图文内容，重开自动复位到第一章。
- **「关于」弹窗**：底部工具栏「i」打开软件信息——应用图标、真实版本号
  （`get_app_version`，浏览器调试环境显示兜底文案）、免责声明、许可说明与项目仓库链接
  （经 `open_url` 走系统浏览器）；固定大小、可拖动。
- **GModal 两个 opt-in 能力**（默认关闭，既有调用零影响）：`resizable` 右下角手柄调整大小
  （`useModalResize` 基线 + delta，钳制宽 480–95vw / 高 320–90vh，手动调整后脱落 size 档
  避免 max-w 钳制放大）；`maximizable` 页头最大化/还原（fullscreen 档切换，最大化时抑制
  拖动偏移与 resize 手柄，还原后拖动偏移与手动尺寸完整恢复）。

### Changed

- 帮助/关于按钮由占位实现（`window.open` 假地址、硬编码 v1.9.0 的 alert）替换为真实弹窗；
  删除死键 `common.aboutMessage`，新增 i18n 域 `help.json`（中英）与
  `ui.modal.maximize/restore`。

### Fixed

- 颜色标记「无颜色」选项引用不存在的 i18n 键 `ui.colorPicker.none`，改指既有
  `ui.colorPicker.noColor`，消除 intlify 缺键控制台警告（显示此前走 label 回退，不受影响）。

## [1.37.0] - 2026-12-05

### Added

- **发送到重放总是新建条目**：同一请求可重复发送到重放（同 path、正文不同的报文各自
  独立重放），不再按原请求去重；发送链路补全正文后换发前端唯一 id（
  `utils/repeaterEntryId.ts`），原请求 id 保留为 `sourceRequestId` 供重放 DTO 的
  `original_request_id` 与历史关联。
- **「发送到 X」成功反馈**：发送成功后底部工具栏目标模块入口图标高亮闪烁 3 次
  （`stores/moduleFlash.ts`，重放/攻击/编解码/比较/并发测试/Mock 共用，
  `prefers-reduced-motion` 下自动禁用）。
- **设置 → 工具 → 重放**（第 18 个设置页）：「发送后自动跳转到重放」开关
  （`config/ui.yaml` `repeaterAutoJump`，默认关）；开启后发送即切模块、选中并滚动
  定位刚发送的条目（`stores/repeaterEntry.ts` pendingFocusId），可直接编辑再重放。

### Changed

- 布局切换组统一为重放器分段样式：`ViewModeToggle` compact 变体换肤为白底描边分段组 +
  激活项蓝色渐变填充（accent 变体保留浅蓝面板用于相邻组区分）。
- 流量日志：报文布局切换组上移到页面顶栏（页面布局组右侧，浅蓝 accent 面板 +
  组名悬停提示），报文详情区自带工具条整行移除，节省一行纵向空间。

### Removed

- 重放工具栏「A」字体设置按钮（与报文查看器内字体设置入口功能重复；字体设置弹窗
  本身保留）。

## [1.36.0] - 2026-12-05

### Added

- 移动端扫码体验重构（子模块 `dingdong-mobile`）：
  - **CA 指纹级复用**：本机已信任同一根 CA 时扫码直达连接页并跳过安装（安装前现场复核），
    曾下载未安装的离线复用本地 PEM，不再重复安装/下载；桌面端重建 CA 后旧二维码提示
    「证书已更新，请重新扫码」。登记表 `dingdong.caRegistry.v1`，PEM 按指纹分键缓存，
    旧单一缓存键自动迁移。
  - **扫码历史**：去重置顶（同一 `host:port#指纹` 只保留一条）、上限 50；首页默认显示最近
    3 条，可「查看全部」进入完整页面，支持搜索（主机/昵称/指纹）、排序（最新/最早/昵称）、
    过滤（全部/已信任/未安装/同一主机最新）与滑动删除。
  - **相册扫码**与手动输入：从系统相册选图识别二维码（Android Photo Picker）。
  - **深色视觉**：墨夜金钟主题（近黑 + 古铜金），扫码/历史/确认/证书/连接五页与共享品牌
    组件统一；证书页重做为品牌 Hero、指纹卡、状态区与四步时间线。
- 桌面端设备昵称与二维码导出：`get_proxy_qr_payload` 新增
  `nickname/hostname/style/links`，连接串追加可选 `&n=<URL 编码昵称>`（旧 App 忽略）；
  新增 `regenerate_mobile_nickname` 命令（四种风格：优雅/俏皮/极客/简约，默认优雅，
  避开最近 8 个昵称），持久化 `config/mobile.yaml`；命令总数 137，调试桥不桥接写命令。
  扫码弹窗新增昵称身份条（换一个/风格 chips）与「导出二维码」：隐藏深墨金卡片渲染
  昵称 + 主机名·IP:端口 + 高纠错二维码 + CA 指纹前缀，导出 3x PNG
  （`dingdong-qr-<昵称>-<ip>.png`）。
- **完整报文截图**：报文截图拆分为「可视区域」与「完整报文」长图（raw/pretty 离屏
  重建、hex 全量展开，行数与像素阈值防护）。

### Changed

- 报文信息与工具并入【请求】/【响应】标题行（Teleport 注入），工具按发送到/视图/导出
  拆为三个分组入口；HTTP 历史与流量日志过滤栏支持收缩（零高度隐藏）/内联/浮窗三态，
  开关位于表格工具条「弹窗查看表格」右侧，位置与几何按页面各自记忆；正式接入
  `@dingdong/ui` 组件库（vendor tgz + tailwind preset + 词条基底）。
- PC 扫码弹窗重设计为 600px 双栏：左栏二维码白卡（描边+投影+扫码提示），右栏浅色
  昵称身份条 + 信息卡列表（连接串与 CA 指纹单行截断并各带行内复制按钮），底部按钮
  减为三个。
- 桌面扫码弹窗拆分：`QrCodeModal` 只做编排，昵称条/详情/ADB 面板/导出卡拆为独立组件；
  二维码 URL 改为按所选局域网 IP 从 `payload.links` 取，删除前端本地拼接模板。

### Fixed

- 移动端 root 设备扫码后 CA 安装停在「等待安装」、必须手动点按钮：PEM 就绪（下载或缓存
  复用）且 root 可用时自动写入系统证书区+用户证书区（复用 `installCaSystem` 双写链路，
  仅自动尝试一次，失败回退手动按钮/高级面板）；非 root 设备保持手动经系统弹窗确认
  （Android 平台限制）。
- 移动端已连接 VPN 时重新进入应用被重置到扫码页并中断代理：隧道改为应用级共享单例
  （页面销毁/返回/导航不再 `stop`），Activity 重建或冷启动时读取平台侧状态，
  仍连接的会话直接落到「连接」页展示已连接与运行时长，不重启、不重复 start；
  扫码后的连接页改为 `push`，返回先回到底部导航所在的首页而不是退出应用。
- 打包版（WebKitGTK）「导出二维码」图片异常：html-to-image 捕获
  `position:fixed` 离屏宿主时 foreignObject 被栅格化为空白（全黑），改为捕获内部静态卡片本体；
  foreignObject 内亦不绘制 512px 位图（二维码区空白），二维码改为内联矢量 SVG 渲染。

## [1.35.0] - 2026-12-04

### Added

- 设置页按 Burp 分类重构为 **5 组 17 页**（工具/项目/网络/用户界面/套件），全部接入真实 IPC，
  删除性能/安全/高级占位页与只写 localStorage 的假代理页。「代理」页改为真实监听配置编辑
  （与状态栏共用 `config/proxy.yaml`，保存即重启监听、失败回滚）；新增 Mock、目标域、流量日志、
  工程与临时文件、显示与语言、报文编辑器等设置页。
- 设置侧栏新增【全部】【用户】【项目】作用域标签：目标域/拦截规则/代理自动化/Mock/流量日志
  5 页支持页内切换用户级与当前项目级（项目覆盖用户，可一键清除回退）；标签只过滤目录。
  标签行右侧新增【全部展开】【全部收缩】，分组标题可单独折叠。
- YAML 设置包导入/导出（`format: dingdong-settings`、`version: 1`）：导出全部/仅用户/仅项目；
  导入整份预校验、失败零改动、运行期逆序回滚；不含证书/私钥与最近工程。新增 9 个设置 IPC
  命令（`get/save_ui_settings`、`get/save_shortcuts`、`get/save_scoped_settings`、
  `clear_scoped_project`、`export_settings`、`import_settings`），命令总数 134。
- 界面语言/报文等宽字体迁移到 `config/ui.yaml`、快捷键迁移到 `config/shortcuts.yaml`，
  启动时由后端加载后挂载前端，重启与导入后保持一致。
- 浏览器调试桥新增只读命令 `get_ui_settings` / `get_shortcuts` / `get_scoped_settings`
  （白名单 95）；设置写、导入、导出不桥接。
- Windows 防火墙放行：启动代理后自动检查系统防火墙，规则缺失且该 exe 未自动弹过时请求一次
  UAC，添加程序级 TCP 入站规则 `Dingdong`（覆盖代理与 CA 下载端点全部端口）；取消后按未放行
  呈现且不再自动打扰。设置「工具 → 代理」页与手机连接二维码弹窗新增放行状态与「添加/修复
  放行规则」按钮（程序升级路径变化后可重建）。新增 `get_firewall_status` /
  `ensure_firewall_rule` 两条命令（总数 136），标记文件 `config/firewall.yaml`；调试桥仅桥接
  只读 `get_firewall_status`（白名单 96），提权写操作不桥接。Linux/macOS 返回
  `supported=false`，非 Windows 行为不变。

### Changed

- 彻底移除旧版本兼容代码：旧品牌/旧库导入（`DINGDONG_LEGACY_DIR`）、启动 schema 补列与
  参数/通用字段回填、时间戳归一化、拦截规则 v1 迁移、JSON→YAML 兼容读取、`plugin.json`
  兼容导入、pending 工程文件、localStorage 旧键迁移与 Intruder 旧键清理。
- 设置侧栏搜索与作用域标签叠加过滤，Enter 直达、Esc/× 清除；双作用域页保存整份校验，
  非法值整体拒绝。
- 同步更新 `AGENTS.md`、`doc/ai/IPC契约.md`、`doc/ai/数据与配置.md`、`doc/ai/前端模块.md`、
  `doc/ai/功能状态.md`、`doc/使用/设置.md`、`doc/使用/数据与路径.md`、`doc/开发/工程文件格式.md`
  等文档。

### Fixed

- 崩溃恢复告警永不收敛：进程死于临时工程首次保存之前（如 `tauri dev` 高频重启）时，
  工作目录里数据库已存在但工程清单 `files` 仍为空，恢复校验失败后目录被永久保留并
  每次启动重复告警。现恢复路径以磁盘事实重建清单完成回收（含 DELETE 模式热
  `-journal` 残体的自动回滚重试）；可证明不含用户数据（空目录树、仅原子写残留的
  `*.tmp`/`-wal`/`-shm`）的无 session 残体静默清理。
- 干净退出（无未保存变更）时不再遗留工作目录等待下次恢复。
- 临时工程目录下的 `.lock` 文件随进程退出成为无主文件后永久累积：启动时经排他锁
  探测清扫无主锁（活跃实例持有的锁不受影响）。
- 移动端（子仓 `dingdong-mobile`）扫码页在 release 构建即报「An unexpected error occurred.」：
  R8 full mode 裁剪了 MLKit 组件注册器的无参构造器（ComponentDiscovery 反射实例化失败 →
  `BarcodeScanning.getClient()` NPE），6.0.11 内置 consumer 规则单星号覆盖不到子包。
  现补 `android/app/proguard-rules.pro` keep 集（上游 7.5.0 同款，不升级插件），并为
  `MobileScanner` 增加 `errorBuilder`，失败时显示真实错误码与原因而非统一文案。
- 移动端扫码进入证书页后界面卡死（ANR）：root 探测经 MethodChannel 在主线程同步执行
  `su`，Magisk 授权弹窗未应答时 `inputStream.readBytes()` 无超时挂起；且 `su()` 先读输出
  再 `waitFor`，声明的超时永远不生效。现 root 探测移入后台线程、`su()` 并发抽干
  stdout/stderr 后按 `waitFor(timeout)` 判定（到时销毁子进程），授权等待窗口放宽到 20s。
- 移动端 CA 安装页 root 检测结果不可见且无重试：Magisk 授权弹窗应答窗口只有约 10 秒，
  错过或被拒后「写入系统证书区」入口静默消失，用户无从得知原因也无从重试。现页面内展示
  root 检测三态（检测中 / root 可用 / 未授权 + 底层原因），未授权时给出 Magisk 放行指引
  （含「Magisk 主程序被隐藏或冻结时弹窗不会显示」提示）并提供「重新检测 root」；App 回到
  前台自动复检。真机排查确认一次设备侧环境问题：Magisk 主程序被 `pm hide` 隐藏时
  SuRequestActivity 无法显示，所有 root 请求 10s 后自动拒绝。

- 移动端 root 设备「写入系统证书区」后 Chrome 仍报 `ERR_CERT_AUTHORITY_INVALID`：
  真机实测 Chrome 132 不信任运行期 tmpfs 覆盖层写入的系统区证书（PEM/DER 载体均
  拒绝；Conscrypt 系 App 正常），只信任用户证书区。现一键安装同时写入用户证书区
  `/data/misc/user/0/cacerts-added/<hash>.0`（等效系统设置安装、随重启保留），
  证书区载体统一为 PEM（此前写 DER，与系统自带证书格式不一致）；「写入系统证书区」
  在已安装状态下也可重跑，旧版本装过的设备可补齐用户区。
- Windows 防火墙自动提权在 PATH 被裁剪（系统/用户 PATH 不含
  `System32\WindowsPowerShell\v1.0`）的机器上静默失效：后端裸 `powershell` 名 spawn
  直接 ENOENT，UAC 不弹、规则不建，而提示标记已先写入导致此后永不自动重试。现外层
  提权与本体内层 `Start-Process` 均改用 `%SystemRoot%` 绝对路径。同时「添加/修复放行
  规则」删除旧规则的判定从显示名收窄为内部规则名 `Dingdong`，不再连带清除系统为旧
  版本副本自动生成的同名放行规则（Windows 11 实机 E2E 发现）。

## [1.34.0] - 2026-11-22

### Added

- 「发送到比较」右键入口全模块覆盖：HTTP 历史右键菜单（单条 + 多选批量，批量逐条追加到
  比较器左侧候选、末尾统一切页）、流量日志分发目标注册表新增比较器目标、重放历史行右键
  （发送请求/响应到比较，无响应时禁用）、攻击目标行右键（发送模板到比较，成对 § 位置标记
  自动剔除）、并发测试结果行右键（发送请求/响应到比较）。新增通用行右键菜单组件
  `RowContextMenu`（fixed 定位 + 视口翻转 + Esc/点击外部关闭）供三处复用。
- 插件 UI 桥新增 `dingdong.sendToComparer(text, label?)` 能力：插件在自界面内对任意内容
  调用桥即可发送到比较器并自动跳转；桥能力清单新增防漂移单测（客户端暴露方法与宿主路由
  case 逐一对齐）。

## [1.33.0] - 2026-11-22

### Added

- 新增「报文比较」模块（对标 Burp Comparer 并增强，纯前端零 IPC）：词 / 行 / 字节三档对比
  粒度（Burp 仅 Words/Bytes），双侧候选条目列表（粘贴剪贴板 / 加载本地文件，字节保真），
  每侧点选一条即实时出结果与相似度百分比徽标；词档差异词高亮、行档 LCS 整行对齐
  （双栏/统一视图可切）、字节档 hex 三列渲染 + 差异区间表（点击定位）；通用 LCS 算法层
  （`utils/compare/`，超 400 万 cell 自动降级贪心对齐）并与重放器 DiffViewer 共用；
  条目区与结果区间分割条可拖拽调高度；条目区支持左右 / 上下两种布局切换（标题栏切换组，
  布局与分割高度持久化）；流量详情/重放器报文工具栏新增「发送到比较」入口；
  底部菜单/快捷键目录（Ctrl 数字已占满，新模块默认不绑定）注册。条目仅内存，退出即清空。

## [1.32.1] - 2026-11-22

### Fixed

- 代理自动化「HTTP 匹配替换 / WebSocket 匹配替换」规则编辑弹窗内容贴边溢出：误用了大容器的
  零内边距 body class，恢复弹窗默认内边距。
- 代理自动化「TLS 直通」编辑弹窗「主机为正则表达式」复选框被整宽表单样式撑满、文字竖排：
  表单样式选择器限定直接子元素，不再命中复合控件内部 input；「端口」标签、输入框与
  复选框改为同一水平行排列。
- 代理自动化规则表「启用」开关一刀切：5 条 Burp 预置规则 id 全部为空，切换任一开关会联动
  其余规则（行选中/编辑/删除/排序同样错乱）。预置规则改为固定唯一 id（前后端一致），
  加载配置与新建条目对空 id / 重复 id 统一兜底生成唯一 id。
- 代理自动化「TLS 直通」粘贴/新增条目 id 为空导致的多条目互相覆盖、开关联动、重复粘贴误判。

## [1.32.0] - 2026-11-22

### Added

- 代理自动化新增「杂项」页签（对标 Burp Proxy settings > Miscellaneous，10 个开关，默认值
  与 Burp 一致）：回客户端响应使用 HTTP/1.0（仅 HTTP/1.x）、响应加 `Connection: close`、
  HTTP/1 入站请求补 `Connection` 头（默认开）、剥入站请求 Proxy-\* 头（默认开）、剥
  `Sec-WebSocket-Extensions` 头（默认开）、解压压缩请求（默认关）/响应（默认开，入库即
  解压后字节，拦截视图看到解压后内容）、浏览器错误页抑制（默认关=展示错误详情页）、
  条目不发送代理历史（Burp 完全语义：跳过入库/事件/插件链，支持仅 Scope 外）。
  HTTP/1 keep-alive 不重复建模（见设置 → 网络 → HTTP）；Accept-Encoding 已全解码
  （gzip/deflate/br/zstd）无需过滤；上游 HTTP/1.0 为平台限制（hudsucker 强制上行
  HTTP/1.1）。请求侧挂在拦截判定前，响应侧仅作用于全量缓冲响应。
- 设置 → 拦截规则新增「默认拦截状态」三选一（对标 Burp）：启动时启用 / 启动时禁用
  （默认）/ 恢复上次关闭应用时的状态；仅应用启动时生效，工程切换仍恢复切换前运行态。

### Fixed

- 代理自动化「杂项」页签内容超出弹窗高度时最后一项被裁切：页签根容器补内部滚动
  （`overflow-y-auto`）。

## [1.31.0] - 2026-11-20

### Added

- 代理自动化（对标 Burp Proxy settings）：新增「代理自动化」配置域并在代理管线上自动生效——
  ① 响应修改规则 9 开关（HTML 表单反隐藏/高亮、去 disabled/maxlength、去 JS 校验、
  删全部 script/object、HTTPS 链接降 HTTP、去 Secure cookie 标记，仅 text/html，按原
  Content-Encoding 解码-改写-重编码）；② HTTP 匹配替换规则表（7 Item × Regex/Literal，
  预置 5 条全禁用 Burp 同款规则，body 类 ≤1 MiB 防 ReDoS）；③ WebSocket 匹配替换
  （c2s/s2c/both 三向，仅 Text 帧）；④ TLS 直通表（CIDR/正则/精确三种 host 写法，
  命中走原始隧道展示真实证书，无 HTTP 历史；握手失败自动加条目启发式）。
  每层均有「仅 Scope 内生效」开关；配置分层持久化（工程级 `config/proxy_auto.yaml`
  覆盖用户级）。入口：代理页工具栏布局切换组左侧快捷弹窗 + 设置 → 代理自动化子页，
  共用同一编辑器（编辑弹窗内置 Test 试算对照预览；齿轮菜单支持恢复默认规则与
  YAML 导入/导出）。新增 5 个 IPC 命令（get/set/test/load/save）。

- 插件右键动作支持二级菜单：manifest `actions` 新增可选 `group`（仅 `sendTarget` 动作可用，
  ≤64 字节），「发送到插件」按 插件 → 分组 → 动作 渲染嵌套子菜单；子面板 fixed 定位，
  按视口自动左翻/上移，叶子标签截断并带 tooltip，多选时可扫描提示改为右对齐
  `n/m 可扫描` 徽标。单插件显示插件名标题 + 分组，多插件先列插件。
- 请求右键菜单在渲染后按实际尺寸收敛到视口内（替换 180×300 估算），靠近右/下边缘不再裁切。
- SQLMap 插件 7 个右键动作归入「扫描 / 会话与 Header / 命令与本地执行」三组。

### Changed

- 「发送到插件」叶子只显示动作标题（插件名改为面板标题），修正长文案换行挤压与滚动裁切。

### Fixed

- 修复抓包请求的 query 在原始报文、URL 列、复制、重放、攻击/并发测试等前端重建链路中
  丢失的问题；统一从完整 URL 派生 origin-form target。
- 原始报文、复制/下载与字节视图的 Header 统一为标准拼写和固定顺序（Host 优先），
  修复全小写、乱序展示；不改变后端存储与 HTTP 语义。

## [1.30.0] - 2026-11-17

### Added

- 新增「并发测试」模块（对标 [TurboHammer](https://github.com/GitHubNull/TurboHammer)，MIT）：
  入口与「重放」同级，内部代号 `hammer`。用于竞态条件、限流失效、幂等性缺陷等
  并发触发式安全测试。Rust tokio 引擎（N 个 VU worker、连接池预连接、HTTP/1.1
  管道批量先写后读、Blast 首批公平份额全排干、每请求超时、优雅停止排空）+
  Go 脚本宿主子进程（固定 main.go 胶水 + `hammer/hammer` API 包 + 用户 `Attack()`
  脚本三件套，stdlib only，按源码哈希编译缓存于
  `config/hammer-script-cache/`）；脚本经 `hammer.SetConcurrency/SetPipeline/
  SetTimeout/SetBlast/SetBlastDelay` 声明引擎配置，`hammer.Queue(req, cb)` 排队
  请求，回调按响应设 `MarkColor/MarkNote`、`MarkIssue`（按类型去重）。11 个内置
  模板（优惠券/秒杀订单/上传/注册/幂等/会话/限流/数据一致性/转账/工作流/VPS 重装）。
  前端：配置面板（请求报文编辑 + Go 脚本编辑器 + 模板下拉 + 协议/端口 + 粘贴智能
  解析 curl/原始报文）、8 列实时结果表（虚拟滚动、排序、过滤、行背景标记、详情
  弹窗、自动跟随）、统计栏（总数/成功率/avg/max/min/RPS）、HTML/Markdown 导出。
  结果 FIFO 10 万行全内存，退出即清空；新增 5 个 IPC 命令（共 119 个）与 5 个事件
  （共 25 个），浏览器调试桥 5 命令全量放行、5 事件加入转发
- 「发送到并发测试」入口：HTTP 历史右键、流量日志分发目标、重放历史记录，
  载入请求报文并切换到并发测试模块
- 新增 DdIcon `dd-hammer`（法槌 + 琥珀火花，线性/实心双版本），用于并发测试模块
  入口与各「发送到并发测试」入口；DdIcon 体系增至 63 个

### Fixed

- 修复请求报文以裸 `\n\n` 结尾且无正文时 `parse_raw_request` 越界 panic：前端
  CodeMirror 会把 `\r\n` 规范为 `\n`，经 UI 发送的报文必触发该 panic（调试桥连接
  被直接断开），现按实际终止符长度（`\r\n\r\n` / `\n\n`）取正文并补 2 个回归测试
- 修复模块导航栏（MenuToolbar）缺少「并发测试」入口，模块无法从顶栏切换

### Changed

- 并发测试工具栏字段（模板/协议/端口）标签并排放到输入框左侧，副标题改为
  标题旁 ⓘ 悬浮提示，工具栏压缩为单行

## [1.29.0] - 2026-11-17

### Added

- 新增 HTTP Mock 模块（对标 helloMocker）：入口与「重放」同级，默认快捷键 Ctrl+0。
  代理请求命中规则时不访问真实上游——按「等于 / 包含 / 正则 / 前缀 / 后缀 + 可选方法」
  匹配，规则按优先级与列表顺序首条命中；响应支持静态报文（状态 / 头 / 正文 / 延迟）、
  Go 脚本（`handle(req) (*MockResponse, error)`，panic/超时合成含错误栈的 500）与转发
  上游（仅改写真实上游，历史 URL 不变）。命中照常入库并备注 `[Mock] <规则名>`，复用
  响应拦截、插件、流量日志与 captured 事件；支持规则启停/优先级、总开关、脚本超时
  （1–120 秒）与规则上限（1–5000）、JSON 导入导出、从 HTTP 历史/流量日志/重放历史
  「发送到 Mock」预填，以及用户级/工程级 `config/mock.yaml` 分层持久化。新增 4 个 IPC
  命令（共 114 个），浏览器调试桥只放行只读的 `get_mock_config` /
  `load_mock_script_file`
- 设置页新增「基础设置 → 拦截规则」：与拦截面板头部的规则弹窗共用同一份
  请求/响应/WebSocket 规则与编辑选项配置（`get_intercept_config` /
  `set_intercept_config`），整份保存到当前工程 `config/intercept.yaml` v2；页面不控制
  总拦截开关，关闭时显示提示条。规则编辑区抽取为共享组件 `InterceptRulesEditor`，弹窗与
  设置页复用，含 `validate`/`snapshot` 接口与 10 个新增单测
- 新增 DdIcon `dd-intercept-rules`（三条规则清单线 + 琥珀暂停双竖条，线性/实心双版本），
  用于展示「拦截规则」语义
- 新增 DdIcon `dd-mock`（窗口 + 琥珀闪电，线性/实心双版本），用于 Mock 模块入口与
  「发送到 Mock」各入口；DdIcon 体系增至 62 个

### Changed

- 拦截面板头部「拦截规则」按钮由文件列表图标（`RiFileList3Line`）更换为
  `dd-intercept-rules`，与设置页导航图标一致
- Mock 工具条按钮改为图标在左的横向布局（新增规则为主按钮，导入/导出浅灰按钮并以分隔线
  分组），规则空态在列表内水平垂直居中；`GSwitch` 滑轨改用内边距布局，修正圆点下移与
  右侧溢出（全局开关组件生效）

## [1.28.0] - 2026-11-16

### Added

- 设置页左侧「设置分类」下新增搜索框：按分组名、页面名与每页关键词（中英，如「端口」
  定位代理设置、`fingerprint` 定位证书管理）实时过滤，命中文字高亮；Enter 直达首个
  结果，Esc 或 × 清空，无结果显示空态与清除按钮。关键词词典随中英 i18n 词典分文件维护，
  搜索与高亮为纯函数（`components/modules/settingsSearch.ts`），附 10 个单测

### Changed

- 设置各标签页统一为全宽自适应布局：证书管理、快捷键、工程备份、日志设置与网络设置
  四页移除固定最大宽度与居中约束，内容面板与「代理设置」一致铺满面板宽度（仅保留合理
  内边距），消除各页宽度不一的问题

## [1.27.0] - 2026-11-16

### Changed

- HTTP 报文详情弹窗的报文布局切换组移至标题栏「全屏」按钮左侧，隐藏报文区自带工具栏行；
  `GModal` 新增 `compactHeader` 紧凑页头（内边距 8px 16px、标题 16px），页头高度由 65px
  降至 49px，为报文内容区回收纵向空间
- 报文等宽字体迁入「设置 → 界面设置」：新增字体族/字号/行高全局配置与实时预览，立即生效并
  持久化到 `dingdong_settings.ui.codeFont`；未做临时调整的面板重新进入时使用该全局值。
  查找栏齿轮菜单移除「字体设置…」入口；报文/重放/拦截/攻击工具栏的字体弹窗保留，仅临时
  调整当前面板
- WebSocket 帧详情原始/十六进制视图跟随全局等宽字体

## [1.26.0] - 2026-11-16

### Changed

- 代理模块布局切换组统一收进顶部页签栏右侧（`GTabs` 新增 `#actions` 插槽）：依次为
  「页面布局」（白底面板，作用于当前页签，HTTP 历史与 WS 历史各自记忆）与「报文布局」
  （浅蓝 accent 面板，作用于 HTTP 历史报文区）两组，间距 12px、背景可区分，整组与
  按钮均带悬停说明，明确提示切换的是哪个布局
- 删除 HTTP 历史 / WS 历史面板自带的表头布局切换行与 HTTP 历史详情工具栏行，回收
  纵向显示空间；WS 历史并入页签栏统一控制（上下布局为其默认），拦截页签不显示布局组。
  报文布局状态提升为跨面板共享（`stores/viewLayout.ts`）：HTTP 历史、流量日志与报文
  详情弹窗联动，「标签页」模式下选中列表项仍自动跳到详情子页签
- 请求列表空态样式与报文显示区对齐：40px 灰色图标 + 标题「暂无请求数据」+ 操作提示，
  列表区域内垂直居中（`GTable` 新增可选 `emptyText` / `emptyHint` 属性）

## [1.25.0] - 2026-11-16

### Added

- 工程文件自动备份（Burp 风格）：设置-基础设置新增「工程备份」页，可开关（默认开启）
  并配置间隔（1–90 分钟，默认 15）；后台每 15s 巡检，到期先把未保存变更落盘，再原子
  复制为同目录单文件 `<工程>.ddproj.backup`（每周期覆盖，崩溃/断电不留半份备份）；
  临时工程跳过并显示提示；关闭或切换工程时重置计时，设置改动 ≤15s 生效。配置写入
  `config/projects.yaml`（`backupEnabled` / `backupIntervalSeconds`，旧配置缺字段取默认），
  无新增 IPC 命令/事件。
- 自制 DdIcon 品牌图标体系（60 个，24px 线稿、RemixIcon 兼容风格 + 琥珀品牌点缀）：
  主导航 9 模块、插件图标 20 个（键名与后端 `UI_ICONS` 一一对应）、领域功能 16 个、
  状态/空态 9 个、路线图预留 6 个；SVG 源在 `src/frontend/src/assets/icons/`，
  组件 `@/components/ui/icon`（`<DdIcon name size>` + `ddIconComponent` 包装），
  零依赖校验 `pnpm run icons:check`（已并入 `make lint`，含 icon-preview.html 评审页生成）。
  通用控件图标继续用 RemixIcon，规范见 `doc/ai/图标体系.md`
- DdIcon 实心变体：60 个图标各配实心版（`assets/icons/solid/`，`evenodd` 真镂空 +
  一处琥珀填充点缀），`<DdIcon variant="solid">` 切换；评审页每格线性/实心并排对照，
  默认触点仍用线性风，实心供将来按场景选用

### Changed

- 中文界面将「入侵器」统一更名为「攻击」：底部导航、发送到攻击入口、攻击工作台文案、
  快捷键动作与相关文档/索引同步；内部代码标识与英文文案保持 Intruder，命令、事件与
  数据契约不变。
- 主导航、代理/目标模块页签、插件入口栏、状态栏手机入口、GEmpty 空态、
  「发送到攻击」入口等品牌触点改用 DdIcon 自制图标；
  `resolveFasIcon`/`pluginIconComponent` 兼容 dd-* 名称，调用方无需改动

## [1.24.0] - 2026-11-16

### Added

- 新增只读命令 `peek_project_file`：从 `.ddproj` 的 `project.yaml` 读取工程元数据
  （名称/描述/委托方/测试人员/标签/临时标记/开始与更新时间/修订号/格式与数据库版本/
  应用版本），并附文件大小与文件修改时间；任何失败不抛错而是返回 `error` 字段与
  已得到的文件信息。IPC 命令 109→110，浏览器调试桥白名单 80→81（只读放行）
- 最近工程列表项悬浮时向右侧弹出元数据卡片（名称+临时徽标、时间、版本、文件大小/
  修改时间、完整存储路径），按需加载并缓存；移除原生 title 提示避免双弹窗
- 「打开工程」确认弹窗显示所选工程元数据卡片与完整路径（含经文件选择器打开、
  不在最近列表中的工程），元数据不可用时显示原因与路径

### Changed

- 「打开工程」确认弹窗与全部 compact 弹窗（攻击报文、载荷/资源池配置等）内边距收紧：
  GModal 新增 compact 模式 body 瘦身规则（px-4 py-3），与已紧凑的头部/底部一致

## [1.23.0] - 2026-11-16

### Added

- 拦截面板内联报文编辑（Burp 风格）：选中队列条目后右侧报文查看器直接可编辑
  （复用重放器原始/美化/十六进制编辑与查找，二进制 body 走 Base64 无损链路），
  底部「恢复原状 / 丢弃请求 / 转发请求」一体操作栏；编辑后转发自动提交修改
  （Content-Length 由后端按配置自动更新，插件已解码体改动时自动回编码），
  未修改则原样转发；WebSocket 帧沿用内联帧编辑器。删除旧只读查看器与
  「修改请求」弹窗及其 15+ 个附属组件/composable。
- 拦截规则引擎 v2（Burp 式）：请求/响应两张独立规则表（逐行 And/Or 左结合、
  Rust 正则条件、禁用行跳过、排序与启停，空启用表 = 全拦截），WebSocket
  c2s/s2c 与「仅拦截 Scope 内消息」开关，请求/响应 Content-Length 自动更新开关；
  整体校验后持久化为项目级 `config/intercept.yaml` v2，v1 配置启动自动迁移。

### Changed

- 工程管理侧栏拆分为上下双卡片并优化滚动。

### Fixed

- 修复拦截「转发请求」首次点击静默失败、需点两次才生效的问题：`modify_intercepted_request`
  会广播 `queueUpdated`，前端以全新对象重放整条队列导致编辑快照被清空、转发链
  NPE 落入静默 catch；编辑器改为按条目 id 监听并在 await 前捕获编辑状态。

## [1.22.0] - 2026-11-15

### Added

- 插件清单 `plugin.yaml` 支持可选 `ui.icon`（内置图标集 20 个，导入时校验非法规格），
  缺省时入口显示插件名称首字符彩色徽标。
- 右侧栏新增「插件」入口导航：声明 `ui.entry` 或 `configSchema` 的插件生成入口
  （禁用的置灰仍可打开），点击后中间区域切换为插件自掌控工作区（身份栏 + 全幅
  sandbox iframe），底部模块菜单不高亮，切换任一模块即退出工作区。
- 仅声明 `configSchema`、未提供自定义页面的插件，在入口工作区显示自动生成的兜底
  配置表单（保存经 `set_plugin_config`，运行中的插件收到 `onConfigChanged`）。
- 新 IPC `log_plugin_ui_message`：插件页面 `window.dingdong.log()` 转发到全局日志
  （target `plugin_ui`，单条截断 4 KiB；浏览器调试桥不桥接，桥下静默失败）。

### Changed

- 插件输出与错误（`logf`/`logErrorf`、stderr、运行时错误）默认写入全局日志
  （「日志」模块，target `plugin_output`），录制关闭时与全局日志规则一致丢弃；
  插件可在自己的页面内另建专用日志视图。
- 底部「插件」管理页改为工具栏 + 表格 + 只读元数据面板（名称/版本/作者/级别/
  作用域/钩子/描述/最近错误），不再显示源码、配置、页面、输出、错误页签。
- `PluginInfo` 新增 `icon` 与 `configSchema` 字段，供右侧入口与兜底表单直接使用；
  IPC 命令总数为 109 个（调试桥白名单不变，仍排除日志写类命令）。

### Removed

- 删除右侧通用工具栏（`CommonToolbar`，其请求操作/过滤器/工具/统计等为占位或
  与主界面重复的功能）；右侧栏只保留插件入口导航。
- 删除插件详情的源码预览、`PluginDetailTabs` 与 `PluginOutputView` 组件。

## [1.21.0] - 2026-11-14

### Added

- 最近工程支持搜索（名称/路径，忽略大小写，命中片段高亮，×/Esc 清除）与排序
  （最近打开/最早打开/名称升/降），搜索时展示全部匹配项。
- 工程设置弹窗新增「最近工程显示数量」配置（1–50，默认 9），持久化到
  `config/projects.yaml`，面板按配置截断展示。

### Changed

- 最近工程保留上限由 10 条提高到 50 条（旧版本读取超过 10 条的 `projects.yaml`
  会校验失败回退默认设置，属降级场景已知限制）。
- 英文界面工程面板标题改为 "Projects"，避免窄面板换行。

## [1.20.0] - 2026-11-14

### Added

- 项目工程文件（`.ddproj`）：单文件 ZIP 内含 `project.yaml` 元数据（格式版本、
  开始/更新时间、修订号、委托方/测试人员）、项目级 YAML 配置、SQLite 抓包数据与
  `state/repeater.yaml`；支持新建/打开/保存/另存为、SHA-256 校验、`.bak` 备份、
  独占锁与崩溃工作目录恢复。
- 配置分层：Scope、流量日志与拦截规则为项目级配置（缺失时继承用户配置，可固化到工程）；
  代理监听、网络/TLS、插件、脚本、日志设置等仍为用户级全局配置。
- 临时工程：启动自动创建，默认目录 `~/.dingdong/projects/`，文件名模板与目录均可配置，
  默认模板 `%Y-%m%d-%H%M%S` 使用宿主机本地时区渲染；支持预览与校验。
- Repeater 会话（原始请求、重放历史、选中项）随工程保存并跨机恢复。
- 插件清单统一为 `plugin.yaml`（旧 `plugin.json` 仅兼容导入/迁移），插件库
  `plugins.yaml`、插件配置 `config.yaml`；内联清单使用 YAML flow 写法。
- 工程状态栏与工程设置弹窗、最近工程、临时目录/文件名模板配置。

### Changed

- 所有应用自有配置文件迁移为 YAML（`proxy.yaml`、`scope.yaml`、`traffic.yaml`、
  `network.yaml`、`plugins.yaml`、`request-filter-scripts.yaml`、`log-settings.yaml`、
  `log-recording.yaml`）；旧 JSON 启动时自动读取并迁移，原文件保留。
- 拦截规则保存会真实持久化到项目级 `config/intercept.yaml`（旧版仅本地内存）。
- Intruder 全部界面会话状态改为仅内存，退出软件即清空；移除相关 localStorage 读写。
- 数据库增加 `PRAGMA user_version` 结构版本防降级。
- 打开/新建工程改为进程内热切换 SQLite、项目配置与锁，并刷新前端页面；保存/另存为
  增加数据库快照、校验、打包与写入阶段进度，打开/新建/保存/另存为均显示全局进度遮罩。

### Fixed

- 修复工程配置、抓包数据与重放会话无法整体保存到其他电脑继续查看/编辑的问题。
- 修复打开临时工程时调用 `app.restart()` 导致 `tauri dev` 退出、Vite 被关闭，
  新窗口显示 `Could not connect to localhost: Connection refused` 的问题。

## [1.19.0] - 2026-11-14

### Added

- 重放报文文本编辑：原始/美化视图改为基于 CodeMirror 6 的共享编辑器（与十六进制视图
  一致可编辑），编辑经 `update-bytes` 解析管线写回原始请求列表、重放历史与
  localStorage（`dingdong_repeater_data`）；二进制/已压缩正文提示改用十六进制视图，
  非法格式不提交并在视图顶部提示。
- 报文查看器视图增强（原始/美化）：行号 gutter 悬浮显示复制图标，点击复制当前行
  （剪贴板写入失败自动回退 `execCommand('copy')`，成功显示对勾、失败 toast）；
  软换行开关（默认开）；换行符 EOL 显示开关（默认关）；开关顺序 EOL → 软换行 → 行号。
- Ctrl+D 删除光标所在行：重放/历史原始与美化视图、拦截请求头行、拦截正文与
  WebSocket 文本帧输入框、攻击模板编辑器（§ 标记随文本重算）。
- 另存为/下载统一走系统原生保存对话框（`saveBinaryFile` IPC）：请求/响应原文、WS 帧、
  Decoder 输出、render HTML 等经 `useMessageTransfer.downloadText/downloadBytes` 保存，
  成功/失败 toast，用户取消不提示成功。

### Fixed

- 修复重放目标报文在原始/美化/十六进制三种视图下无法编辑、编辑后切换目标即丢失：
  原始/美化视图原为纯展示组件；现编辑结果持久化到本地重放数据。
- 修复从后端同步的重放历史选中后请求行显示 `undefined`、正文为空：历史记录与原始
  请求归一化合并（补齐 host/path/url/body）。
- 修复报文行号复制图标点击无效果：WebKitGTK 下异步剪贴板 API 可能被拒绝且失败被静默
  吞掉，现回退旧接口并提供成功/失败反馈。

### Changed

- 原始/美化视图由 `<pre v-html>` 渲染改为编辑器渲染，查找高亮改为编辑器装饰实现
  （匹配计数、上一个/下一个、自动滚动行为不变）。
- 重放内容面板按选择版本号重置响应状态，避免编辑回写对象换新误清重放响应。

## [1.18.0] - 2026-11-10

### Added

- 快捷键系统：应用内快捷键统一分发（仅拦截已注册组合，不干扰现有 Esc/Delete/F3 交互；
  编辑态守卫），默认 Ctrl+1..9 按底部工具栏顺序切换九大模块，另提供代理启停/拦截开关
  两个可绑定动作（默认无绑定）。设置新增「快捷键」页：录制改键（Backspace 清除、× 解绑）、
  冲突检测（红字提示且阻止保存）、恢复默认、逐条「全局」系统热键（tauri-plugin-global-shortcut，
  注册失败逐行红字提示；浏览器调试桥/Wayland 会话降级禁用）。持久化 localStorage
  `dingdong_shortcuts`；旧默认布局升级自动迁移且保留已改键与全局标记。
- 插件快捷键：插件 manifest 新增可选 `actions` 动作清单（≤64 条，声明后必须实现 `onAction`），
  「设置 → 快捷键」按插件分组枚举动作并可绑定快捷键（含全局热键）触发，复用
  `call_plugin_action` 链路（wire 协议不变）；插件删除后的遗留绑定进入「失效绑定」区并可一键清理。
- 设置新增「网络」组四页（参照 Burp Suite Settings→Network）：连接（平台认证规则/
  超时/上游 HTTP 代理/SOCKS5）、HTTP（重定向类型/流式响应/100-continue/HTTP1/HTTP2）、
  TLS（Verify upstream TLS 默认关、版本与套件协商、会话恢复、SNI、PKCS#12/PEM 客户端证书、
  已见服务器证书）、DNS（IP 版本偏好/解析覆盖）；配置存 `config/network.json`，作用于
  代理上游、重放与攻击。
- 认证：Basic/Digest（RFC 7616）/NTLM v1&v2（含 SPNEGO）自动重试与凭据弹窗
  （`network:credentialsRequired` / `respond_network_credentials`，120s 超时）。
- 上游代理 CONNECT 隧道（Basic/NTLM 多轮）与 SOCKS5 拨号（域名/本地解析、绕过列表），
  支持 DNS 覆盖、连接/空闲超时与 IP 版本偏好。
- 流式响应直通（URL 前缀/高级 Scope；存储开关 tee 聚合 32MiB 后入库）。
- 已知限制：rustls 无 TLS1.0/1.1、弱套件与 unsafe 重协商；客户端证书无 PKCS#11；
  wss 上游不走链式代理/DNS 覆盖；重放/攻击经上游代理仅 Basic（reqwest 限制）。

## [1.17.1] - 2026-11-07

### Changed

- 目录结构重构：桌面源码统一迁入根目录 `src/`——Vue 前端 `frontend/` → `src/frontend/`，
  Rust/Tauri 后端 `frontend/src-tauri/` → `src/backend/`，移动端子模块
  `mobile/dingdong-mobile` → `src/mobile`；`tools/perf-shop`、`scripts/`、
  `doc/`、`.github/` 保持在根目录。`make` 命令入口不变；从 `src/frontend`
  直接运行 Tauri CLI 需带 `TAURI_APP_PATH=../backend`（Makefile 与 CI 已内置）。
  同步更新 Makefile、release 工作流、行数门禁扫描路径与全部文档中的路径引用。

### Removed

- 删除根目录 `design/ui-prototype/`（早期静态 HTML/CSS/JS 界面原型）：实现早已迁入
  `src/frontend`，原型不参与构建、测试与文档导航，仅作为历史包袱保留。

### Fixed

- 移动端断开 VPN 抓包时进程崩溃（fdsan SIGABRT）：Go 核心裸关 Java 创建的带
  fdsan tag 的 tun fd，fd 号被系统回收复用后触发 fdsan 校验失败、整个进程退出。
  改为 Go 侧 `syscall.Dup` 出无 tag 的 fd 交 sing-tun 关闭、原 fd 由 Java 正常
  close，双方各关各的号；Pixel 4 三周期「启动→断开」回归通过。

## [1.17.0] - 2026-11-07

### Added

- 攻击工作台重构为三级模型「攻击目标 → 每次攻击配置（run）→ 该次报文」：
  攻击记录按目标一一对应；run 保存模板/攻击类型/载荷摘要/Grep 列名快照；攻击开始自动
  打开全屏报文弹窗（结果表 + 请求/响应详情），关闭不停止，可从记录行重开。
- 攻击位置改为模板原文任意选区：成对 § + 干净模板 raw UTF-8 字节偏移，后端按原始模板
  从后往前 splice 后重新解析 method/url/header 名/值/body；行号模板编辑器不软换行，
  支持 Auto § / Add § / Clear § 与任意选区。
- 载荷面板：配置目标下拉选集（集号 + § 位置 + 条数）；虚拟滚动条目列表与添加/编辑弹窗
  （双击条目编辑，Paste/导入/去重/清空保留）；字符替换基础值与替换对编辑；整体预览面板
  逐条显示 processing + URL 编码后的结果、原始值对照与 200 条截断提示。
- 资源池预设表格：行内开关互斥表示当前生效池（打开即应用、关闭取消关联）、单击行查看
  只读配置、双击/新建弹窗编辑、删除确认；`dingdong_intruder_pools` 升级为 v2
  `{version, activeId, presets}` 并兼容旧裸数组。
- 「发送到攻击」入口覆盖 HTTP 历史工具栏/右键、流量日志分发目标、流量与重放报文工具栏。

### Changed

- 攻击配置弹窗当前攻击区改为只读摘要，修改统一经池预设完成；编辑启用中的预设保存后
  立即同步当前攻击池。
- 全屏攻击报文弹窗的关闭改为头部左侧「关闭 Esc」按钮，避免与系统窗口关闭按钮误触。

### Fixed

- Case modification / Character substitution 预览只显示原始值、与后端实际生成不一致
  （大小写变换与字符替换语义已与 Rust 对齐）。
- 添加 payload 不再追加不可见空条目；空值在弹窗内校验提示。
- 配置弹窗内嵌套弹窗按 Esc 不再连同外层一起关闭。
- 攻击报文弹窗误点系统窗口关闭按钮导致程序退出的问题。
- 浏览器调试桥补充转发 `intruder:progress` / `intruder:finished` 事件。

## [1.16.1] - 2026-11-07

### Fixed

- 重放页「重放目标」只有 1 个时，点选该目标不再错误显示全部目标的重放历史。
  移除「选中数 = 列表数即视为全选」的误判，历史始终按选中目标 id 的并集过滤；
  全选时也不再展示无主/已删目标的历史记录（空态文案同步更新）。
- 流量日志不实时刷新最新记录（记录已入库，页面看不到）：
  - 重放条目进入流量日志时现在发 `traffic:entryPromoted`（IncludeNow 带响应、
    Pending 提升、无响应的失败重放——`status_code=0` / `has_response=false` 与库内
    一致）；仍不发 captured 事件，代理路径行为不变。
  - 切回流量日志页时自动重拉最新 200 条（与工具栏刷新按钮同语义），修复此前
    仅应用生命周期首次挂载拉取一次、切页不刷新的问题。

## [1.16.0] - 2026-11-07

### Added

- 移动端 CA 系统证书区安装（三条路径，对标 Reqable）：
  - root 设备 App 内一键写入 `/system/etc/security/cacerts`：优先 remount 持久写入，
    动态分区只读设备回退 tmpfs overlay（不随重启持久，界面明示并支持重跑）；
    挂载统一加 `nsenter -t 1 -m` 前缀保证全局命名空间可见；分步执行日志回传。
  - 桌面端 ADB 一键安装：状态栏二维码弹窗新增「ADB 安装系统证书到手机」，
    自动发现设备、push 证书、Magisk（su）或 userdebug（adb root + remount）
    双分支写入系统区并校验；新增 IPC 命令 `mobile_adb_install_ca`（契约 86→87，
    默认不进调试桥白名单）。
  - 用户区流程加强：Android 14+ 深链直达
    `Settings$InstallCertificateFromStorage`（找不到时回退安全设置页）；
    返回 App 自动重检安装状态。
- `subject_hash_old` 双实现（系统证书区文件命名 `<hash>.0` 所需）：Rust
  `cert::subject_hash_old_pem` 与 Kotlin `SubjectHash`，与 OpenSSL
  `-subject_hash_old` 七组向量对拍一致（含大小写、填充、多值 RDN 对抗用例）；
  该算法取原始 DER 的 MD5 前 4 字节小端 hex，不做规范化。
- 移动端自定义 App 图标：复用桌面品牌源图（`frontend/src-tauri/icons/source.svg`），
  flutter_launcher_icons 生成 Android adaptive（前景/背景分离）与 iOS 全套。
- 移动客户端（子模块 `mobile/dingdong-mobile`）阶段 3：VPN 抓包转发真机验收通过。
  `VpnService` 建 tun → gomobile AAR 同进程 mihomo（`tools/core-aar`，gVisor 栈）→
  HTTP CONNECT → 桌面代理，手机浏览器 HTTPS 经 MITM 解密后进入桌面历史；连接页显示
  运行时长与上行/下行统计。外部二进制 exec 方案因 Android `Runtime.exec` 清扫子进程
  fd 而证伪。

### Fixed

- MITM 叶证书有效期修复：rcgen `CertificateParams::default()` 默认 1975→4096
  （2121 年），超过 Chrome 398 天上限导致 `ERR_CERT_VALIDITY_TOO_LONG`（桌面与
  移动端 Chrome 均拒证）；改为签发时 now-5min → now+397 天。
- 移动端 CA 系统区安装（App 内 root 一键 + 桌面 ADB 一键）真机验收修复
  （Pixel 4 / Android 11 / Magisk v31.1 实测）：
  - toybox `nsenter` 会在整条命令行继续解析选项，所有调用统一改为
    `nsenter -t 1 -m -- <cmd>` 终止选项解析（此前 `mount -o rw,remount` 被误解析为
    nsenter 选项而失败）。
  - 可写重挂载返回 0 不代表可写（动态分区 dm-verity 仍只读）：直写失败现在正确
    回退 tmpfs 覆盖层，不再中途报错退出。
  - 覆盖层流程先备份原系统证书再挂载 tmpfs（此前顺序颠倒导致备份到空目录，
    覆盖层里只剩新证书、原系统 CA 全部不可见）。
  - tmpfs 覆盖层内文件带 `tmpfs` SELinux 标签导致普通 App 读取被拒：还原与写入后
    统一 `chcon` 回 `u:object_r:system_file:s0`。
  - 直写落进上次遗留的覆盖层时按 `/proc/mounts` 实况纠正「随重启保留」判定，
    不再误报持久。
  - 桌面 ADB 流程证书暂存改用扁平路径，避开移动端 root 流程遗留的 root 属主
    目录导致 `adb push` 权限拒绝。
  - 补回二维码弹窗「ADB 安装系统证书」按钮与结果/分步展示（此前被误删）。
- 移动端扫码局域网地址选路：过滤 docker/veth/br-/virbr/vmnet/vboxnet 虚拟网卡，
  物理网卡（en*/eth*/wl*）优先、隧道网卡靠后，避免二维码把容器地址发给手机。

## [1.15.0] - 2026-11-04

### Added

- 移动端扫码代理配置：状态栏新增「手机」图标按钮，弹窗展示连接二维码（自定义
  `dingdong-proxy://v1/connect` 协议，含代理地址、CA 下发地址与根 CA 指纹）。
  手机扫码后自动完成代理配置（配套移动客户端 App 随子模块 `mobile/dingdong-mobile`
  交付，Android 优先）。
- CA 证书局域网下发端点：默认端口 17890（被占自动换临时端口），仅 `GET /ca.crt`，
  TTL 30 秒无请求自动停止，二维码弹窗打开期间前端周期保活；复用根 CA，不内嵌进二维码。
- 新增 IPC 3 个：`get_lan_addresses`、`get_proxy_qr_payload`（后端统一做
  `0.0.0.0`→局域网 IP 换算，回环监听时给出不可用提示）、`get_ca_pem`；
  当前 IPC 契约共 86 个命令、15 个事件；浏览器调试桥白名单 70 → 73。
- 局域网地址收集：过滤回环/未指定/IPv6 链路本地，IPv4 私网优先，二维码弹窗支持
  多网卡地址下拉切换；前端浮层层级统一（弹窗 2000 < 浮层 2500 < 通知 3000 < 加载 4000，
  修复分割拖拽线穿透弹窗遮罩）。

## [1.14.0] - 2026-11-04

### Added

- 编解码器（对标 Burp Suite Decoder 并增强）：与「重放」「设置」同级的一级页面
  （底部菜单「攻击」之后新增入口），纯前端实现、零 IPC 改动。三栏流水线布局——
  左输入（Text/Hex 模式切换、文件导入、复制、清空）｜中转换链（每步可视化卡片，
  可上移/下移/删除，输出含文本/字节徽标与预览，错误步骤红标阻断后续）｜右输出
  （文本/Hex 视图，Hex 为 hexdump 格式，超 64KB 截断提示，复制/导出）。
- 编解码算法：Base64 / Base64URL、URL 全编码（Burp 式）/ URL 组件编码、HTML 实体
  （命名 + 数字）、Hex、Unicode 转义（\uXXXX，兼容 \xXX）、Quoted-Printable、
  Gzip / Zlib / Deflate（pako）；哈希 MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512
  （@noble/hashes 1.x）/ CRC32；JWT 解析（Header/Payload 美化 JSON、Signature、
  exp 过期红/绿徽标）。
- 智能识别链：自动检测编码格式（JWT > gzip/zlib 魔数 > QP > URL > Unicode 转义 >
  HTML 实体 > Base64）并迭代解码至稳定（上限 8 层），识别结果实例化为可见可编辑的
  转换链——对比 Burp Smart decode 的黑盒单次解码。
- 转换历史记录（内存，上限 50 条，去重），点击恢复输入与转换链；输入计算 300ms
  防抖，避免哈希/解压随击键重算。
- 「发送到编解码器」联动：报文查看器（流量详情/重放器共用组件）工具栏一键把当前
  报文送入编解码器并自动切换页面。

## [1.13.0] - 2026-11-04

### Added

- 攻击（对标 Burp Suite Intruder）：与「重放」「设置」同级的一级页面（底部菜单
  「重放」之后新增入口），Burp 式布局——左侧请求编辑器 + 攻击结果上下排布，右侧
  竖排 tab（Payloads / Resource pool / Settings）。支持 4 种攻击类型
  （Sniper / Battering ram / Pitchfork / Cluster bomb）、§ 位置标记
  （Auto § / Clear § / Add §，字段内 UTF-8 字节偏移）、7 种 payload 类型与
  processing 规则（含启用开关与上下移排序）、Payload encoding 字符级 URL 编码、
  Simple list 列表操作（Paste / Load… / Clear / Add / Dedup）。
- 攻击 Resource pool：并发 1-32、延迟三模式（Fixed / Random / Increment + 步长）、
  Automatic throttling（命中状态码自动加倍延迟）、本地池预设（新建/编辑/应用）。
- 攻击 Settings 对标 Burp 九段：Request headers、Error handling（网络错误重试
  N 次 + 间隔）、Attack results（Store requests/responses、baseline 对照请求）、
  Auto-pause（appears/missing 表达式命中自动暂停，可继续）、Grep-Match
  （Simple/Regex + 大小写 + 排除响应头，结果表逐规则列）、Grep-Extract
  （捕获组 + 最大长度 + 规则排序）、Grep-Payloads（payload 反射标记）、
  Redirections（Never / On-site / In-scope / Always）、HTTP（连接复用 / 偏好 HTTP/2）。
  攻击级 reqwest Client（重放共享内核零行为变化），in-scope 重定向接目标域求值。
- 攻击结果表：Grep 逐规则 boolean 列、payload 反射列、列显示配置（localStorage
  持久化）、baseline 行高亮、自动暂停行 ⚑ 标记；详情面板请求/响应分段（请求视图
  依赖 Store requests）。
- 新 IPC 命令 `read_text_file`（读文本文件返回 Base64，上限 4MB，供 payload/表达式
  Load… 使用）：IPC 契约 82→83 命令，调试桥白名单 69→70；调试桥转发事件 9→11
  （新增 `intruder:progress` / `intruder:finished` 只读转发）。
- 后端 runner 目录化拆分（`intruder/runner/{mod,attack,row,grep,http}.rs`）；
  旧版配置 JSON 经 serde 默认值兼容（回归测试覆盖）。

### Notes

- 已知简化（详见 `doc/ai/功能状态.md`）：Redirections「Process cookies」为契约占位
  （依赖请求头显式 Cookie）；`update_content_length` 为契约占位（reqwest 自动重算）；
  「Prefer HTTP/2」使用默认 ALPN 近似；DoS mode / Store full payloads 不实现。

## [1.12.0] - 2026-11-03

### Added

- 流量日志「来源」字段：原「工具」列更名「来源」并友好渲染（代理 / 重放 / 插件:<名称>），
  `requests.source` 归并为三值——`proxy`（代理 HTTP 与 WebSocket 握手，旧 `websocket` 值
  启动时自动回填）、`replay`（重放结果写入 requests 表，只进流量日志：主 HTTP 历史、
  站点地图与统计排除，不发 captured 事件，Pending 提升仍实时推送）、`plugin:<名称>`
  （插件请求经代理携带 `X-Dingdong-Plugin` 头，代理在拦截/判定/入库前剥头并归因）。
- 捕获过滤器与显示过滤器的「来源」条件扩展为 代理/重放/插件 三选项，选「插件」时可
  再填插件名称精确匹配（忽略大小写）；旧配置与旧持久化数据中的 `websocket` 值自动
  归一为「代理」。

### Changed

- 重放执行结果除原有 `replay_records` 历史外，同步以 `source='replay'` 写入 `requests`
  表并走捕获过滤器两阶段判定；失败（无响应）的重放也保留请求记录。

## [1.11.0] - 2026-11-03

### Added

- 流量日志（对标 Burp Suite Logger）：新增与「代理」「目标」「设置」同级的一级页面，
  只读请求列表 + 报文查看器（原始/美化/十六进制/渲染、底部查找栏、左右/上下/标签页布局）。
  空数据或未选中行时查看器仍显示占位，查找栏可提前配置；报文与 Hex 均不可编辑。
- 捕获过滤器：来源、方法、Host 包含/排除、路径正则包含/排除、文件扩展名、仅含参数、
  请求正文、状态码表达式、MIME、响应正文、仅要响应等设置模式条件；请求阶段判定
  `Discard` / `IncludeNow`，响应条件挂起为 `Pending` 并在响应写库后提升；配置原子持久化到
  `config/traffic.json`。
- 显示过滤器：复用高级过滤管线（过滤设置 + Go 脚本），新增「工具」来源条件与可排序列，
  过滤器状态跨模块切换恢复；列表支持 keyset「加载更早记录」、导出/截图，以及单条/批量
  「发送到重放器」（分发目标注册表可扩展）。
- 数据库 `requests` 新增 `source`（proxy/websocket）与 `logger_captured` 列及部分索引；
  清空/移除只清标记，不删除 HTTP 历史。旧库启动自动补列，历史记录默认不回填。
- IPC 新增 6 个命令（`get_traffic_config`、`save_traffic_config`、`set_traffic_recording`、
  `get_traffic_requests`、`remove_traffic_entries`、`clear_traffic`）与 1 个事件
  `traffic:entryPromoted`；调试桥白名单 63→65、转发事件 8→9（写类命令仅桌面窗口可用）。
- 前端测试新增流量 store 合并/分页/去重/提升、配置归一化与来源过滤等 21 个用例。

## [1.10.0] - 2026-11-03

### Added

- WebSocket 抓包：握手（升级 GET + 合成 101 响应）入 HTTP 历史，全帧（text/binary/ping/pong/
  close）捕获入库 `websocket_sessions` / `websocket_frames`（1 MiB 截断标记，列表不读 payload，
  详情按需取回，binary 一律 Base64）；「WebSocket 历史」为 Burp 风格跨会话扁平帧表
  （#/URL/方向/类型/会话/长度/时间/端口/TLS/标记 10 列，URL 搜索 + 方向/类型/会话过滤 +
  分页，实时帧置顶追加），详情支持 原始/美化/十六进制 与 binary 下载，状态栏新增 ⇅ 帧统计徽标。
- WebSocket 帧拦截：文本/二进制数据帧与 HTTP(S) 共用统一拦截队列，支持 Forward / Drop /
  Modify 后转发与 30s 超时自动放行；挂起期间 Ping/Pong/Close 控制帧始终直通保活，数据帧
  进 backlog 保序、裁决后不再二次拦截；text 帧用文本编辑器修改，binary 帧用 Hex 编辑器
  修改字节（提交 `modified_frame.payloadBase64`）；拦截规则弹窗新增帧类型/方向筛选下拉，
  队列条目以紫色 `WS ↑↓ TEXT|BINARY` 徽章区分。
- IPC 新增 6 个 WebSocket 命令（`get_websocket_sessions` / `get_websocket_frames` /
  `list_websocket_frame_feed` / `get_websocket_frame` / `get_websocket_stats` /
  `clear_websocket_history`）与 3 个事件（`websocket:sessionCaptured` /
  `websocket:frameCaptured` / `websocket:sessionClosed`）；调试桥白名单 57→63、转发事件 5→8。
- 测试靶站 `tools/perf-shop` 升级到 0.3.0：新增 `/api/ws/echo`、`/live`、`/support`、
  `/large`、`/close`、`/stats` 场景，前端新增「实时中心」与「WS 实验室」页面，并新增
  `ws-probe`（CONNECT、ws/wss、自定义 CA、大帧/扩展头/关闭码）。
- 新增 12 项无头 WebSocket 端到端测试（握手 101、文本/二进制、控制帧、1 MiB 截断、
  9 MiB 不拦截、Forward/Drop/Modify、30s 超时、backlog、扩展头剥离、并发会话）与
  `make ws-e2e` 真实靶站验收（42 项断言，覆盖 wss、双向修改、扩展剥离、实时推送等）。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- 修复 wss 上游不信任 `DINGDONG_UPSTREAM_CA`：此前只给 HTTP 上游挂了自定义根证书，
  WebSocket 上游仍用 webpki 根，导致经叮咚抓自签 HTTPS 靶站的 wss 必然证书失败。
  现在 HTTP 与 WS 上游共用同一套根证书配置。

### Changed

- 文档重构：`doc/` 拆分为 `ai/`（AI 编码代理参考）、`开发/`（人类开发者）与 `使用/`
  （人类使用者）三层；迁移并删除 5 份旧现行文档，统一命令/事件/限额/功能状态的单一事实源，
  校正版本、调试桥事件、上游 HTTP/2、设置页真实范围与日志录制语义等过期描述。
- 修复日志设置页两处与后端行为不符的提示文案；修复 `check-size` 中失效的 Markdown
  行数检查（超过 500 行仅告警，`doc/legacy` 不扫描）。

## [1.9.0] - 2026-11-02

### Added

- 插件系统（参考 Burp Suite Extender）：Go 子进程插件，钩子覆盖 `preSend`/`postReceive`
  代理改写、`decode`/`encode` 详情与拦截视图的加解密回路、`annotate` 流量打标、
  `lifecycle` 生命周期与 `passive` 历史批量分析；执行序按（级别, 名称）排列，钩子携带
  上下游插件的名称/版本/级别链上下文支持管道式协作。
- 新增「插件」顶级页面：插件列表（启停开关、级别行内编辑、钩子/状态徽标）、详情/配置/
  插件页面/输出/错误五个标签页；`configSchema` 自动生成配置表单并热推送到插件进程；
  插件自定义页面运行在沙箱 iframe，经 postMessage 桥调用 `dingdong.*` 受限 API。
- 报文详情与重放器支持插件解码视图（「已解码」徽标），重放/拦截 Forward 编辑明文后经
  `encode` 链加密回写，失败则中止，不会把明文发出。
- IPC 新增 14 个插件命令与 4 个事件（`plugin:statusChanged`、`plugin:output`、
  `plugin:finding`、`request:updated`）；调试桥白名单 40→54。
- 插件开发文档 `doc/开发/插件开发.md`。
- 应用日志系统：自定义 `tracing` 层捕获全量日志事件（info 默认，容量 16384 溢出计
  dropped），录制 worker 攒批（512 条 / 250ms）后异步双写——SQLite `app_logs` 单写线程
  批量事务插入、每 64 批按上限（默认 64 万条）滚动清理，另可按需滚动写文件
  （不滚动 / 按天 / 按小时）。录制支持不限时或 5/10/30/60 分钟自动停止（默认 10 分钟），
  状态持久化。
- 新增「日志」顶级页面：录制开关 + 时长倒计时、实时刷新（500ms 增量拉取）、搜索
  （大小写敏感 / 正则开关）、级别 chips 过滤、时间范围高级搜索、语法高亮（时间 /
  级别 / target / URL / 数字 / 引词 / 搜索命中）、行号开关（默认开）、导出
  （.log 文本 / .csv，上限 5 万行）与清空。
- 「设置 → 日志设置」子页：文件开关、目录、文件名前缀与日期格式、滚动方式、时间格式
  （默认 `%Y-%m-%d %H:%M:%S.%.5f` 本地时区毫秒）、DB 条数上限，经 `config/log-settings.json`
  持久化并热生效。
- IPC 新增 6 个日志命令（`get_log_settings` / `save_log_settings` /
  `set_log_recording` / `get_log_recording_status` / `get_logs` / `clear_logs`）；
  调试桥白名单 54→57（仅只读日志命令）。

### Changed

- `filter_script/build.rs::ensure_binary` 泛化为接收渲染后源码与缓存盐，插件与过滤脚本
  共享同一编译缓存底座；旧过滤脚本缓存键变化，首次升级后自动重编一次。
- 契约计数更新：命令 46→66、事件 5→9、调试桥白名单 40→57。

## [1.8.0] - 2026-11-01

### Added

- 目标页新增「站点地图」标签页：按域名和目录分层的 URL 树，仿 Burp Site map 空态文案；
  节点展示成功/错误/总数徽标，支持展开折叠与选中。
- 新增后端聚合查询命令 `list_site_map` 与 `list_site_map_requests`：从全量历史按 host/path
  聚合，只查元数据、不读 body；右侧列表展示节点下请求（方法/路径/状态/大小/时间），
  单击行经报文详情弹窗查看完整报文。
- 站点地图数据纯按需拉取（tab 激活或刷新按钮），无后台定时任务；浏览器调试桥白名单
  同步支持两个新命令（38→40）。

### Changed

- 通信适配器通用 `call` 分发逻辑抽取为共享模块 `adapterDispatch`，
  Tauri 与浏览器调试适配器复用同一份方法表。
- 项目版本号同步至 1.8.0；IPC 契约文档命令计数 44→46。

## [1.7.0] - 2026-11-01

### Added

- 重写共享十六进制报文视图：16 列字节、第 8 字节分组、固定列头、自动扩展地址、ASCII 预览、
  行号开关、跟随字体/行高与搜索高亮，并复用普通/正则查找及上/下一个匹配。
- 新增右侧 Canvas Minimap：大报文按像素采样，支持点击轨道、拖动导航块，并随正文滚动、
  搜索跳转和面板尺寸变化同步。
- 新增 Hex 内联字节编辑：双击字节进入两位十六进制输入，`Enter`/`Tab` 提交、`Esc` 取消，
  支持请求与响应编辑；主详情、报文详情弹窗和重放器同步回写。
- 二进制报文体按原始字节展示和编辑，通过 Base64 字段保存；重放接口新增 `body_base64`，
  二进制请求按原始字节发送。
- 补充 Hex 字节模型、实际字形度量、选择映射、搜索裁剪、Minimap 导航、报文解析和重放映射测试。

### Changed

- HTTP 历史移除重复标题与记录数，历史切换按钮改用紧凑头部；主详情、报文详情弹窗和重放器
  的报文/工具栏垂直间距统一收紧。
- 重放器未选择请求时保留完整请求/响应界面、显示模式、查找栏、字体和布局设置，仅禁用无数据操作。
- Hex 与 ASCII 表头改为按实际渲染字形定位，兼容 WebKit 字体回退；字节点击、选择和编辑框共用
  同一份渲染几何。
- 报文截图克隆时复制 Canvas 位图，保留 Minimap 内容。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- 修复 Hex 偏移栏与正文独立滚动造成的错位、列头与字节列不一致、ASCII 列头未对齐的问题。
- 修复 WebKit 打包版双击后编辑框失焦、键盘输入不生效的问题；编辑态增加页面级键盘兜底。
- 修复二进制 Body 编辑后编码丢失和重放发送 Base64 文本而非原始字节的问题。

## [1.6.0] - 2026-11-01

### Added

- 重放原请求与重放历史表格新增独立本地过滤，支持 URL/关键字、方法、Host 与状态码组合筛选。
- 重放历史按上方原请求选择联动：单选显示对应历史，多选显示并集，完整全选显示全部历史。
- 请求报文工具栏新增「发送到重放」入口，复用现有请求去重与详情补全流程。
- 新增重放历史关联、选择范围及列表过滤单元测试。

### Changed

- 重放页右侧报文详情与下方历史表格填满剩余空间，压缩请求/响应标签标题栏并保留分割条布局持久化。
- 重放原请求表格统一选择、排序、列配置、多选与删除操作，数字和字符串 ID 使用一致比较规则。
- 证书设置页升级为白/蓝浅色双栏布局，展示真实 CA 字段、安装结果及 Linux/macOS/Windows 信任指南。
- 主菜单顺序调整为代理、重放、目标、设置；「关于」弹窗与 UI 常量同步当前版本。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- 修复重放历史单条删除事件不匹配、历史项「重新重放」仅打印日志而不发送请求的问题。
- 修复响应对比中重放响应 Body 未从 Base64 解码的问题。

## [1.5.0] - 2026-11-01

### Added

- HTTP 历史高级过滤升级为弹窗，新增响应、URL/Body 参数、MIME、状态表达式、扩展名、备注、
  高亮颜色、监听端口、时间与大小条件，以及多字段正则/大小写/全词/正反向搜索。
- 新增当前已加载历史的异步远程过滤：按需读取正文、显示更新/待评估/失败状态并支持重试；
  主列表与表格独揽弹窗共用同一过滤管线。
- 新增独立顶级「目标」页面及「目标域」标签页，支持 Include/Exclude、子域和高级
  Protocol/Host or IP range/Port/File 规则、粘贴 URL、文件载入与原子持久化。
- 新增 Go 脚本过滤与脚本库，支持新建、文件/库载入、保存、应用、编译缓存、分批执行、
  超时与取消；脚本可读取完整请求元数据、二进制 Body 和 `InScope`。
- Go 编辑器集成 CodeMirror 6，提供语法高亮、24 个 `HistoryItem` 字段类型/中文说明补全和
  `matches` 入口片段；脚本库支持最多一条快速启用，也允许全部停用。
- 请求元数据新增 Body 参数标记、响应存在状态和真实监听端口；旧库启动时分批回填 Body 参数标记。

### Changed

- 「过滤设置」与「Go 脚本」改为按 Apply 时当前页签互斥生效，另一模式不再叠加；弹窗外快速搜索、
  方法、Host 与状态码分组在两种模式下继续生效，Go 全停时不调用远程过滤并直接通过公共候选。
- 高级过滤弹窗标题、页签与底栏紧凑化，Go 编辑器占用全部剩余高度；受信任脚本警告默认折叠，
  设置页与脚本库独立滚动，颜色过滤显示九种实际色块并增加独立区间距。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- Target Scope 高级模式此前忽略规则 Prefix，现将非空 Prefix 作为基础范围与高级字段同时匹配；
  空 Prefix 时退化为纯高级规则。
- 高级过滤弹窗校验失败时自动滚动到错误提示，避免错误信息留在可视区之外。
- 过滤警告改为可展开的详情弹窗，完整展示长错误（如 Go 编译诊断）而不是被截断。
- 载入 Go 源文件的原生对话框默认预选 `.go` 过滤条件。

## [1.4.0] - 2026-10-31

### Added

- HTTP 历史表格双击行打开「HTTP 报文详情」弹窗：仅展示请求/响应报文，复用主详情区的布局切换、
  字体设置、行号、视图切换、搜索与复制/下载，支持全屏；遮罩/ESC/内容点击均不关闭，只能点关闭
  按钮退出；在「HTTP历史表格独揽」弹窗内双击同样生效。
- 请求/响应报文区新增「截图报文可视区」：截取当前正文可视区域（含行号与当前滚动位置），
  支持另存为 PNG 或复制到剪贴板；渲染视图因 iframe/PDF 无法可靠截图而禁用。

### Changed

- 顶部主标签栏（拦截 / HTTP历史 / WebSocket历史）改为紧凑高度（约 48px → 36px），
  请求列表/请求详情等子标签样式保持不变。

## [1.3.0] - 2026-10-31

### Added

- 代理支持同时监听多个地址/端口：顶部状态栏新增左右结构监听控件（端口辉光灯 + 单一按钮），
  单击启停、长按（或右键 / Shift+Enter）打开监听配置弹窗，可增删多条 `host:port`。
- 监听配置持久化到 `app_data_dir()/config/proxy.json`，桌面端与浏览器调试桥共享；
  运行中保存会立即重启全部监听，新配置启动失败自动恢复旧配置。
- 新增 `get_proxy_config`、`save_proxy_listeners` 命令，调试桥白名单同步扩展至 26 个。
- 请求表格新增页脚工具：导出当前页为 XLSX（全部或选中行）、当前页表格截图
  （另存 PNG / 复制到系统剪贴板）。
- 请求表格新增「弹窗查看表格」：大窗口展示过滤结果，自带搜索过滤（URL/方法/主机/状态/
  内容类型/时间/大小）、列配置与独立分页；表头左侧提供序号列与多选开关，头部可切换全屏
  （贴合窗口视口）与还原；页脚可导出本页全部或选中行的 XLSX，并支持表格截图（另存/剪贴板）；
  点击表格单元格只同步主列表选中项，弹窗仅通过关闭按钮退出。
- 新增 `write_binary_file` 命令，`save_file_dialog` 支持自定义 filters；
  桌面端集成 `tauri-plugin-clipboard-manager` 写入 PNG 剪贴板。

### Changed

- 顶部 HTTP 统计只显示总数/成功/失败数字，详情改为悬停提示；移除「已停止」徽标与端点徽标。
- 顶部状态栏移除内存与时间占位显示（内存采样尚未接入，后续按需加回）。
- 左右侧栏收放按钮移至顶部状态栏左右两端，侧栏可完全收起（不再有 40px/20px 悬停箭头档位）；
  状态栏收起按钮移至底部工具栏最右端，顶部可完全收起，收起后不再悬浮恢复箭头。
- 右侧工具栏移除「代理控制」区（启停、端口输入、代理设置），代理启停统一由顶部控件承载。
- 请求表格「多选」开关从右侧操作区移到左侧头部按钮组，紧跟序号列开关。
- `DINGDONG_PROXY_PORT` 自动开启时临时单端口监听 `0.0.0.0:<port>`，不再改写监听配置。
- 列配置弹窗移除与快速配置重复的「显示模式」单选区；「快速配置」上移至弹窗顶部，
  并高亮当前勾选命中的预设。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- 监听配置弹窗中端口输入被自动转为数字后保存抛错（`draft.port.trim`），导致「保存并应用」
  无响应。
- 列可见性配置启动时被强制重置为全部字段、且表格按窗口宽度丢弃已启用列，导致快速配置保存后
  「不生效」；现按保存的配置完整渲染，超出宽度改为横向滚动。

## [1.2.0] - 2026-10-29

### Added

- 报文显示区重构：请求/响应各自独立的显示模式标签页（请求为原始/美化/十六进制，响应另含渲染）；
  内容可美化（JSON/XML）时默认「美化」，否则「原始」，永不自动渲染。
- 报文显示区底部整行查找栏：设置齿轮在左，可配置正则/区分大小写/自动滚动，并提供「字体设置」入口；
  搜索框自适应宽度并带清除按钮，每个报文区独立搜索。
- 请求列表新增多选开关（默认隐藏勾选列，开启后支持表头全选/半选并联动批量删除、发送到重放器）
  与序号列显示开关，均位于表格头部。
- 顶部状态栏可收起（收起后顶部中央悬浮箭头恢复），左右侧栏支持三档宽度循环
  （展开 250px / 收起 40px / 贴边 20px，贴边档仅露出半个切换箭头）。
- 列配置必选字段精简为「序列」「URL」，「极简模式」预设仅显示这两列。

### Changed

- HTTP 历史面板布局切换组移到报文工具栏右侧，并与面板头部切换组复用同一组件（图标、顺序一致）。
- 报文元信息行统一承载行号/字体/复制/下载操作，移除各视图重复的工具栏与字体弹窗；
  未选中报文时也完整渲染报文显示区并显示无数据占位。
- 请求列表「清空历史/重置序号/调试元数据」移入表格头部左侧，未选中时不再占用独立工具栏行。
- 工具栏图标按钮去文字标签保留悬停提示，表格表头序号列改为 `#`；
  GButton/GInput/GSelect/GSearchInput 等基础控件与过滤区、拦截面板头部、菜单工具栏统一紧凑样式。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- 表格勾选/全选未同步到应用选择集合（已选计数、批量删除、发送到重放器均不生效）。
- 列可见性配置对表格列不生效。

## [1.1.0] - 2026-10-26

### Added

- 新增 `make bench-shop` 电商靶站性能基准：以 `tools/perf-shop` 为目标的混合真实
  负载（商品列表/详情/搜索、SPA、图片/资产、少量下单），HTTP 与 HTTPS 双 profile
  同轮对比，HTTPS 走完整 MITM TLS 链路并输出 TLS 开销比。
- 基准阈值回归机制：`--mode record` 以实测中位数落盘判定阈值，check 模式按阈值
  自动判定 PASS/FAIL。
- 新增 `docs/performance/` 性能报告存档区（索引 + 首版基线报告
  `reports/2026-10-26-v1`），后续版本报告持续归档于此。

## [1.0.0] - 2026-10-26

首个带版本号的正式版本，完成 Go/Wails 到 Rust/Tauri 的完整迁移并定名**叮咚 (Dingdong)**。

### Added

- Rust/Tauri v2 后端：`hudsucker` MITM 代理流量捕获，SQLite（rusqlite + WAL，单写线程）落库。
- 拦截队列与请求重放服务。
- CA 证书管理：复用 RSA 根 CA、按域名签发 ECDSA 叶证书，支持 Linux/macOS/Windows 安装。
- 旧数据导入：迁移 `goditing` 历史抓包数据与既有 CA（源库只读）。
- 自定义上游 CA 信任（`DINGDONG_UPSTREAM_CA`），支持抓 HTTPS 自签名测试目标。
- 自动化 HTTP 代理抓包 E2E 测试（`cargo test`，30 项）。
- `make bench` 合成源站吞吐基准（500 RPS 口径）。
- `tools/perf-shop` 电商性能靶站子模块（独立仓库 GitHubNull/dingdong-perf-shop）。

### Changed

- 产品品牌定名叮咚（Dingdong），应用图标刷新。
- 前端历史列表分页，去除全量 localStorage 缓存。
- 代码规模门禁：单文件行数硬上限并配套拆分重构。

### Changed

- WebSocket 历史默认改为上下布局（仍可切左右/标签页）；报文详情按内容自动判定视图：
  可打印文本默认原始视图（保留美化/十六进制标签），不可打印内容自动且仅显示十六进制。
- WebSocket 报文详情新增查找功能：文本视图高亮 + 上一个/下一个；十六进制视图支持字节序列
  搜索（`48 65` / `4865` / `0x48 0x65` 等价，支持跨 8 字节分组、不跨行）。
- WebSocket 帧表工具栏改为响应式换行：默认宽度不再挤压遮挡，窄窗口时计数与操作按钮
  自动换行右对齐。

### Fixed

- WebSocket 快速关闭竞态：双向共享 tungstenite 状态机在 Close 握手期竞争写入报
  `Sending after closing is not allowed` 时视为良性跳过继续读流；晚到的关闭码会覆盖错误终结，
  会话不再误记为 error、close 帧双向完整入库。
- WebSocket 状态栏会话总数/活跃数改为随会话事件实时增减（此前只在 init 快照读取）。
- WebSocket 控制帧（PING/PONG/CLOSE）详情此前不触发按需加载、十六进制视图报「数据解码失败」；
  现所有非文本帧都会取回 payload（Base64），原始视图显示关闭原因/控制帧信息，十六进制正常渲染。

- Linux 下 certutil 帮助命令非零退出时 NSS 信任安装失败的问题。
- 打包产物 UI 验收缺口补齐。

### Removed

- 移除旧 Go/Wails 后端，Rust/Tauri 为唯一实现。
- 清理遗留 IPC 与前端无用代码。

[Unreleased]: https://github.com/GitHubNull/dingdong/compare/v1.16.0...HEAD
[1.16.0]: https://github.com/GitHubNull/dingdong/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/GitHubNull/dingdong/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/GitHubNull/dingdong/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/GitHubNull/dingdong/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/GitHubNull/dingdong/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/GitHubNull/dingdong/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/GitHubNull/dingdong/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/GitHubNull/dingdong/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/GitHubNull/dingdong/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/GitHubNull/dingdong/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/GitHubNull/dingdong/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/GitHubNull/dingdong/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/GitHubNull/dingdong/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/GitHubNull/dingdong/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/GitHubNull/dingdong/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/GitHubNull/dingdong/compare/f57eadb...v1.1.0
[1.0.0]: https://github.com/GitHubNull/dingdong/tree/f57eadbae28d0fa0eb75ec08e51945cb617180d6
