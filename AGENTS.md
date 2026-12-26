# AGENTS.md

本文件是本仓库面向所有 AI 编码代理（Claude Code、Qoder、Codex、Cursor 等）的唯一权威说明。
事实优先级：**代码 > 本文件 > `doc/ai/` > `README.md` > `doc/开发/` > `doc/使用/`**。
发现本文件与代码不一致时，以代码为准，并顺手修正本文件。

## 1. 项目定位

**叮咚 (Dingdong)** 是一款跨平台 HTTP(S) 代理流量捕获、拦截与重放的安全测试桌面工具。

- 用户：安全研究人员、渗透测试工程师、Web 开发者
- 形态：Tauri v2 单进程桌面应用，Rust 后端 + Vue 3 前端 + 系统 WebView
- 定位：覆盖代理与重放的核心工作流，保持轻量、开箱即用
- 边界：仅面向**已获授权**的测试目标

## 2. 技术栈

| 层 | 选型 |
|---|---|
| 桌面框架 | Tauri v2（声明 2.11.5，锁定 2.12.5） |
| 后端 | Rust 1.97.1 已验证，依赖实际要求 ≥1.86；MITM 代理 `hudsucker 0.25`（启用 `http2`） |
| 前端 | Vue 3（下界 3.3.4，锁定 3.5.44）、TypeScript ~5.1.6、Vite 4.5.14 |
| UI | Tailwind CSS 3.4.17（原子化，不依赖组件库） |
| 字体 | 内置 Sarasa Mono SC 1.0.44（SIL OFL 1.1，400/600/700 三档，`src/frontend/src/assets/fonts/sarasa/` + `src/mobile/assets/fonts/sarasa/`；界面与报文默认，经 `styles/fonts.css` 的 `--font-sans`/`--font-mono` 变量与 Flutter `appFontFamily` 统一接入；全局禁连字；许可 `public/licenses/SarasaGothic-OFL.txt` 随包分发） |
| 状态 | 业务 store 为普通 `reactive` / `ref` 模块；Pinia 2.3.1 仅遗留代码使用 |
| 多语言 | vue-i18n 11（`legacy: false`）；仅 `zh-CN`（默认）/`en-US`，词典按域分文件（`src/frontend/src/i18n/messages/`），deepMerge 组装 |
| 图标 | 统一用独立包 `dingdong-icons`（367 个 `dd-*` 线性/实心、10 组 + `DdIcon` / `ddIconComponent` / `ddMonoIconComponent` / `resolveFasIcon`）；主应用经 `@/components/ui/icon`（含迁移目录 `ddCompatIcons.ts`）与 `@/utils/fasIconMap` 消费；`@remixicon/vue` 仅作库内 8 条缺口兜底与 `dingdong-icons/remix` 转出口（规范见 [`doc/ai/图标体系.md`](doc/ai/图标体系.md)） |
| 存储 | SQLite，`rusqlite` bundled + WAL，单写线程 |
| TLS | `rustls` + `rcgen`（内置固定根 CA：证书与私钥编译期嵌入 `src/backend/assets/ca/`，启动物化到 `certs/`；ECDSA P-256，按域名签发 ECDSA 叶证书） |
| 重放 | `reqwest`（rustls，不自动解压，30s 超时） |
| 插件/脚本 | Go 子进程（Go 1.20+，仅标准库；`GOPROXY=off` / `GOTOOLCHAIN=local`） |

`src/backend/Cargo.toml` 的 `rust-version = "1.77"` 是历史字段，与 `hudsucker 0.25`
要求的 ≥1.86 不一致；不要据此降低构建工具链，改动该字段需单独立项。

## 3. 仓库地图

| 路径 | 职责 |
|---|---|
| `src/` | 全部源码根：`frontend/`（Vue 前端）、`backend/`（Rust/Tauri 后端）、`mobile/`（移动端子模块） |
| `src/frontend/` | Vue 3 前端项目根（package.json、vite.config.ts、tsconfig、index.html、public） |
| `src/frontend/src/` | Vue 业务实现 |
| `src/frontend/src/components/` | 布局、请求列表、详情、拦截、重放、设置、目标域、日志、插件、流量日志、WebSocket 帧表、环境变量、流水线（`pipeline/`，vue-flow 画布 + 导航器 + 可折叠侧栏 + 分类节点面板 + 底部状态栏（搜索/统计/缩放）+ 右键菜单/快捷键 + 三页签右栏 配置·调试·帮助 + 注入/调试/便签节点 + YAML 导入导出 + 手动执行弹窗/动态流水线结果页签/绑定重放加密/手动激活模式（组内分段控件，互斥激活/多选激活））、新手引导（`onboarding/`）、公共层（`common/`：筛选/字体设置弹窗、`ui/{GEmptyAction,GMultiSelect}.vue` 应用专属组件、WebSocket 帧详情）与 `ui/icon/` 图标兼容转发层（旧 `components/ui` 组件 fork 已删除，通用控件统一来自 dingdong-ui）；报文查看器适配层在 `components/repeater/composables/{viewerAdapters,useViewerAdapter,useSectionAdapter,useViewerExport}.ts`（内核为库 `GHttpMessageViewer/GHttpMessagePanel/GHttpMessageToolbar`），分栏统一 `components/layout/AppSplitter.vue`（库 GSplitter；旧 `dingdong_*_layout` 首次迁移到 `dingdong_split:<module>:left|top`，`RepeaterSplitLayout.vue` 为双轴三栏），共享 CodeMirror 语法高亮位于 `utils/httpEditor/`（仅长图截图调试桥兜底用；业务编辑器统一库 `GCodeEditor`） |
| `src/frontend/src/components/layout/AppTitleBar.vue` | 32px 自绘标题栏（仅 Tauri 运行时渲染）：图标 +「叮咚 - 当前模块/插件名」+ 拖动区 + 最小化/最大化/关闭；窗口无边框（macOS Overlay 红绿灯），由 `lib.rs` setup 运行时创建（label 恒 `main`） |
| `src/frontend/src/components/traffic/` | 流量日志工具条、只读列表、捕获过滤器表单与分发目标注册表 |
| `src/frontend/src/components/intruder/` | 攻击工作台：紧凑目标过滤条与目标表、攻击记录（每次攻击配置 run 列表 + 模板/类型/载荷摘要快照）、行号 § 模板编辑器（任意选区）、攻击报文全屏弹窗（结果表 + 报文详情）、配置弹窗（载荷：配置目标下拉 + 条目列表/增改弹窗 + 逐条预览；资源池：预设表格 + 启用开关 + 双击编辑弹窗；设置） |
| `src/frontend/src/components/mock/` | Mock 模块：规则列表、规则编辑器（静态/Go 脚本/转发三种响应子编辑器）、静态响应报文三视图往返（`composables/staticResponseMessage.ts`）、脚本测试弹窗 |
| `src/frontend/src/components/hammer/` | 并发测试模块：主面板（工具栏 + 报文/脚本分栏 + 结果区）、实时结果表（虚拟滚动/排序/过滤/标记/导出）、统计栏、请求报文编辑器、curl/原始报文粘贴智能解析（`smartParse.ts`）、HTML/MD 报告导出、「发送到并发测试」 |
| `src/frontend/src/components/session/` | 会话管理模块：面板五页签（会话管理/字段管理/方案管理/默认字段/配置）与作用域条、会话编辑/报文解析导入/从报文更新三弹窗、会话选择器、自动解析候选与四态 diff 表、搜索过滤（`sessionSearch.ts`） |
| `src/frontend/src/components/environment/` | 环境变量模块（对标 Burp 插件 burp-environment）：工具条（简洁/高级模式切换、作用域条、搜索、新建变量、导入/导出/ⓘ）、高级模式当前环境条（下拉切换/新建/重命名/删除）、替换作用范围复选框条、变量表（启用/变量名/自动更新/当前值/默认值/持久化/描述/操作，双击编辑）、变量编辑弹窗（Go 脚本编辑区 + 测试烧瓶）、导入导出（`useEnvironmentTransfer.ts`）与 `environmentUtils.ts` |
| `src/frontend/src/components/authz/` | 权限测试模块：九页签（测试：对标 repeaterManger 主页三栏——左上基准报文表（ID/API/Method/协议/域名/路径 + 搜索/删除 + 右键发送到比较/删除）、左下扁平越权记录表（跨运行倒序 + 四态色标 + 搜索/清空 + 统计栏 + 目标过滤 chip）、右侧工具条（新建/清空/超时/发送=按运行配置跑一次越权/保存响应/布局下拉）+ 可编辑请求编辑器 + 只读响应查看器 + 状态栏，工作台状态在 `stores/authzTest.ts`；运行配置页签（模式三选 + 角色矩阵 + ID 载荷编辑器，配置存 `authzTestStore.runConfig`）；判决规则组编辑器（AND/OR 条件行 + 颜色/备注/持久化）；Scope；去重配置；API 规则（含规则测试面板）；重放配置；测试信息；报告导出）、「发送到权限测试」联动（`sendToAuthz.ts`） |
| `src/frontend/src/composables/` | 过滤、选择、长按、远程过滤、报文查看、Toast 等组合式逻辑 |
| `src/frontend/src/stores/` | 请求列表、事件批处理、统计与筛选、Scope、日志、插件、流量日志、WebSocket 会话/帧、环境变量等状态 |
| `src/frontend/src/services/api/` | 通信层：Tauri/开发 Web adapter、`ipcApiService`、类型与映射 |
| `src/frontend/src/services/api.ts` | 通信层统一导出（barrel） |
| `src/frontend/src/utils/` | 报文格式化、表格/报文截图（文本长图由后端渲染，前端 Canvas2D 分块为调试桥兜底）、导出、过滤配置、旧键迁移 |
| `src/frontend/src/router/`、`views/` | 单页入口与主视图 |
| `src/frontend/src/types/` | 历史遗留类型定义，业务代码不再新增引用 |
| `src/backend/` | Rust 后端、Tauri 配置、capabilities、图标 |
| `src/cli/` | 独立 crate 双二进制：`dingdong-cli` 客户端（clap 参数解析、运行时 bootstrap 自动发现/环境变量、`/invoke` `/events` `/capabilities`、`doctor/info/invoke/requests/proxy/intercept/replay/site/scope/pipeline/watch/commands/schema`）+ `dingdong-mcp`（MCP stdio server，协议 2025-06-18，`src/cli/src/mcp/`：把 217 条控制面命令按 `argsExample` 推导 inputSchema 暴露为工具，内置 `events_tail`，支持 `--category/--exclude/--max-result-bytes`），`make cli` / `make mcp` 构建；发布流程按三平台产出 `Dingdong-<tag>-cli-*` 与 `Dingdong-<tag>-mcp-*` |
| `src/backend/src/commands/` | Tauri 命令（代理/请求/拦截/重放/证书/系统/文件/过滤/Scope/站点地图/日志/插件/流量日志/WebSocket/Mock/环境变量） |
| `src/backend/src/proxy/` | hudsucker MITM、CA authority、捕获 handler、WS 握手/帧捕获与拦截仲裁（`ws_handler.rs`）、跳过规则、上游 TLS |
| `src/backend/src/intercept/` | 内存队列、规则匹配、拦截 DTO |
| `src/backend/src/replay/` | 重放执行与历史 |
| `src/backend/src/filter/` | 候选 ID 高级搜索、Scope 与 Go 过滤编排 |
| `src/backend/src/filter_script/` | Go 编译缓存、分批执行与脚本库 |
| `src/backend/src/firewall/` | Windows 防火墙放行（程序级 TCP 入站规则 `Dingdong`；状态查询与一次性 UAC 提权添加/修复；标记文件见 §5） |
| `src/backend/src/scope/` | 目标域模型、存储、匹配与 DNS 缓存 |
| `src/backend/src/plugin/` | 插件清单/存储（`plugin.yaml`、多文件 Go `files`）、Go 脚手架、长驻宿主、链执行、被动分析、静态 UI loopback 服务（`ui_server.rs`） |
| `src/backend/src/logging/` | tracing 捕获 Layer、录制 worker、滚动文件 sink、`log-settings.yaml` |
| `src/backend/src/traffic/` | 流量日志配置、捕获过滤器、两阶段判定与 `traffic.yaml` 存储 |
| `src/backend/src/proxy_auto/` | 代理自动化（对标 Burp Proxy settings）：响应修改 9 开关（lol-html）、HTTP 匹配替换引擎、WS 匹配替换、TLS 直通匹配、Misc 杂项（HTTP/1.0 改写、Connection 头、Proxy-* 剥除、WS 扩展剥除、请求/响应解压、抑制错误页、不入历史）与 `proxy_auto.yaml` 分层存储 |
| `src/backend/src/intruder/` | 攻击：payload 展开/变体迭代/runner/变体应用；复用 replay 执行内核 |
| `src/backend/src/mock/` | HTTP Mock：规则模型/五种匹配、分层 `mock.yaml` 存储、静态/Go 脚本/转发三种响应解析、Go 脚本编译缓存与超时执行 |
| `src/backend/src/session/` | 会话管理（对标 Burp 插件 sessionSwitcher）：会话/字段定义/方案/默认字段模型与校验、分层 `session.yaml` 存储（scoped `Session`）、五位置替换引擎（header/JSON/XML/form/urlencoded，json_path·xml_path）、报文解析五级降级与关键词预勾选（`parse.rs`/`auto_parse.rs`）、四态 diff（`update.rs`）、YAML 导入导出；挂点于 replay 执行内核（重放/攻击）与代理捕获 handler（代理通道，默认关） |
| `src/backend/src/pipeline/` | 报文变换流水线（Node-RED 式节点图：钩子 × 方向矩阵、**钩子启用互斥**（每自动钩子全局至多一张启用图；`manual` 手动执行钩子豁免全局开关，启用互斥由 `manualActivation` 激活模式决定：互斥激活至多一张/多选激活可多张，两处分级入口共享同一份 `pipeline.yaml`）、Main+Seq 双平面激活传播、**显式入口语义**（图含 hookIn 时它为唯一播种点，无 hookIn 旧图保持全部起点播种）、图级原子 fail-open、字段级定位、内置编解码/AES/SM4/RSA/SM2/SM3、Go 脚本与 function 内联函数节点、24 个 Node-RED 风格扩展节点（功能/网络/序列化/解析/存储）、inject 注入/debug 探针（终点节点 + 尾部实时监听开关 + 图内自增编号）/comment 便签、**hookIn/hookOut 边界锚点**（接收钩子/返回钩子，每图一个、自动维护、不可删除，`graphBoundary.ts` 幂等迁移等价接线）、单图/整份 YAML 导入导出、`pipeline:trace` 实时轨迹、连线流动效（真实脉冲 + 拖拽节点关联边预览）；双轨语义=线上密文直通/展示副本解密/改包发送前重加密；挂点=代理捕获 handler + replay 内核；`pipeline_manual_run` 手动执行 + 重放 `manualPipeline` 严格绑定加密（加密成功前失败不落明文，`MANUAL_PIPELINE_BLOCKED:` 前缀）；待接入清单见 doc/ai/pipeline.md §7） |
| `src/backend/src/environment/` | 环境变量（对标 Burp 插件 burp-environment）：简洁/高级双模式模型与校验（`model.rs`/`model_ops.rs`）、自动更新取值（UUID/时间戳/SHA1/随机/自增精确十进制/Go 脚本）、`{{name}}` 替换引擎（URL 编码、跳过 Host/Content-Length/Transfer-Encoding、按 Content-Type 路由正文、未定义/停用保留字面、每请求生成一次）、分层 `environment.yaml` 存储（scoped `Environment`）、插件式 Go 脚本编译缓存与超时执行、YAML 导入导出（兼容参考插件 `args` 格式）；挂点于代理捕获 handler 与 replay 执行内核（代理在会话替换后执行，重放先于会话替换执行） |
| `src/backend/src/hammer/` | 并发测试（对标 TurboHammer）：Rust 引擎（`engine.rs` 调度 + `worker.rs` 单条/管道批量执行、`pool.rs` 连接池预连接、`http1.rs` 原始响应解析）、`config.rs` 脚本配置提取、`script_host.rs` Go 三件套编译 + JSONL 双工、`build.rs` 编译缓存、`templates.rs` 11 内置模板、`service.rs` 生命周期编排与事件聚合；全部结果仅内存 |
| `src/backend/src/authz/` | 权限测试（对标 repeaterManger 越权测试）：目标/规则/配置/运行/结果/Scope/去重/API 规则/测试信息模型，三层判决（空 Body 专项 → 活跃规则组 AND/OR → 相似度兜底）、内容类型路由相似度（JSON/XML 树形、Jaccard 3-gram、二进制长度比）+ 噪声归一化、空值=移除语义的会话应用、ID 载荷四种位置替换、重放配置（超时/并发/重试/间隔/实时批量入库）真实生效、自动化测试（代理响应落库后 Scope+去重门控自动建目标并运行）、API 提取引擎（4 源 × 4 方法 first-match-wins）、去重链（6 策略 + 3 保留策略 + PATH 兜底）、HTML/MD 报告导出；执行复用 replay 内核（`SessionChannel::Authz` 自动替换默认关），持久化 SQLite（schema v2 十表）+ 用户级全局 YAML（authz-rules/authz-dedup/api-extraction-rules） |
| `src/backend/src/network/` | 网络设置（Burp Network 四页）：配置仓/校验/运行时快照、自定义连接器（SOCKS/链式代理/DNS 覆盖/超时）、TLS 工厂（版本/套件/客户端证书/证书记录）、认证引擎（Basic/Digest/NTLM）、HTTP 行为判定（流式/100/重定向类型） |
| `src/backend/src/text_shot/` | 文本报文长图渲染：内置 Sarasa 等宽字体 + `ab_glyph` 栅格化、语法高亮 token 配色、行号/软换行/EOL 标记、`png` 分带流式输出（`render_text_shot_file` / `render_text_shot_clipboard`），2 万行 / 1.2 亿像素预算自动降采样 |
| `src/backend/src/db/` | schema（含 `websocket_sessions`/`websocket_frames`）、单写线程、`queries/`、数据库文件复制 |
| `src/backend/src/settings/` | 设置域：`ui.yaml`（语言/报文等宽字体/会话入口显隐/重放自动跳转/新手引导完成标记/启动音效与启动动画（互斥）/界面主题/底栏模块入口对齐）、`shortcuts.yaml`、7 类分层配置统一读写（`scoped.rs`：scope/intercept/traffic/mock/proxyAuto/session/environment）与 YAML 设置包导出/导入/预校验/逆序回滚（`bundle.rs`、`import/`） |
| `src/backend/src/project/` | 工程文件格式（`.ddproj` ZIP）、manifest/校验和/锁/备份、工作目录与会话、临时工程、保存/另存为/打开/崩溃恢复、`state/repeater.yaml` |
| `src/backend/src/cert/` | CA 加载/生成、信息、Linux/macOS/Windows 安装 |
| `src/backend/src/dto/`、`utils/` | IPC 返回结构与内部工具 |
| `src/backend/src/web_debug/` | CLI 接入 + 浏览器调试桥控制面（release 也编译，运行时按配置开关）：`config.rs` 有效配置解析、`policy.rs` 访问策略（回环/远程 token/Origin/Host/浏览器分流）、`runtime.rs` 启停与配置切换（写 `config/cli.runtime.json` + debug 旧镜像）、`audit.rs` 审计、`server.rs`（`/invoke` `/events` `/capabilities`）、`capabilities/`（217 条完整能力注册表+dispatch，含 33 条 `localOnly` 本地专属、远程 403 `local_only`）、`whitelist.rs`（旧浏览器 132 条只读白名单） |
| `src/backend/src/events.rs`、`state.rs`、`error.rs` | 事件常量、共享状态、错误类型 |
| `scripts/` | 行数门禁、性能基准与阈值；`scripts/docs/` 使用指南单源生成管线（doc/使用 21 章 + DISCLAIMER → MD/自包含 HTML/A4 PDF，内嵌 Noto 子集字体，`update-font.mjs` 再生字符集），Release `docs` job 同产三份 llms.txt |
| `design/app-icon/` | App 图标设计存档：A/B/C/D 成品（尺寸阶梯、桌面与移动端预览）与对比页 `preview/index.html`；当前选用 D「墨夜 · 金钟」 |
| `doc/README.md` | 文档中心（AI / 开发者 / 使用者三层导航） |
| `doc/ai/` | AI 编码代理参考：架构、模块、IPC、数据、功能状态、专题 |
| `doc/开发/` | 人类开发者：快速开始、架构导读、前后端/插件开发、测试与基准、路线图 |
| `doc/使用/` | 人类使用者：安装、证书、抓包、拦截、重放、过滤、插件、日志、设置、FAQ |
| `doc/performance/` | 性能报告存档（保持，不随文档重构移动） |
| `doc/legacy/` | 迁移前历史资料，冻结，不作为实现依据 |
| `doc/img/` | 历史截图/设计图，仅服务 legacy 文档；不参与扫描 |
| `tools/perf-shop/` | 性能测试电商靶站（独立 git 子模块，0.3.0 含 WebSocket 场景/实验室/`ws-probe`） |
| `src/mobile/` | 叮咚移动端 Flutter 客户端（独立 git 子模块，仓库 `GitHubNull/dingdong-mobile`）：扫码代理配置（扫码/相册/手输、扫码历史、CA 指纹级复用：已装跳过）、局域网自动发现配对（桌面端 UDP 17892 广播 6 位码 + POST /pair，手机自动发现输入配对码）、历史主机统一与一键复用（扫码/配对统一入历史、最近使用置顶、手动添加/编辑桌面与设为当前配置）、按 App 分流（全部/仅所选/排除所选，VpnService allow/disallow + 启动器应用列表）、断线自动重连（退避重试，通知栏断开不重连）与通知增强（host:port/时长/流量/断开动作）、证书缓存管理、诊断日志中心（应用事件 + 内核日志归档、搜索/级别/来源/时间过滤、AI 友好 Markdown 导出）、CA 下载/指纹校验/安装引导、VPN 隧道（已验收）、**CLI 控制服务**（App 内嵌 HTTP 服务默认端口 17893：`/cli/v1/status|invoke` + `/capabilities`，51 条命令含 9 条 localOnly；debug/profile 默认开、release 默认关可在底部「设置」页显式开；回环 ADB 转发免 token，局域网需 remoteEnabled + ≥16 字符 Bearer token 且拒绝 Origin，请求体上限 8 MiB，审计写诊断日志 `source=cli`；`tools/cli/` 宿主端 Go 标准库单二进制 `dingdong-mobile-cli`，支持 ADB 转发/局域网 endpoint、`install` 装 APK+启动+探活、`doctor --deep`、`connect/disconnect/routing/schemes/ca/logs/cli-settings`、`qr decode-image`、设备侧导出/复制与 `invoke/commands/schema`；首次 VPN 授权需手机人工确认一次；对账见 `src/mobile/CLI能力对账.md`；主仓发布流程 `mobile-cli` job 以四平台资产发布 `Dingdong-<tag>-mobile-cli-*`）；墨夜金钟深色主题，业务逻辑在 `lib/core`（平台无关），平台适配在 `lib/platform`；隧道核心 mihomo 经 gomobile AAR（`tools/core-aar/`，产物 `android/app/libs/mobilecore.aar`）同进程嵌入，VpnService tun fd 直传 `sing_tun` gVisor 栈转发到桌面代理 |

官方 SQLMap 插件 `sqlmapWebUIDDClient` 是**独立仓库**（`GitHubNull/sqlmapWebUIDDClient`，
本地联调路径 `/home/wgh/dev/vue_dev/sqlmapWebUIDDClient`），不再作为本仓库子模块；
在叮咚插件页导入其 `plugin.yaml` 使用。公共 UI 组件库 `dingdong-ui`（`GitHubNull/dingdong-ui`）
与图标库 `dingdong-icons`（`GitHubNull/dingdong-icons`）均已发布 npm；主应用以固定版本依赖
`dingdong-ui@0.15.0` 与 `dingdong-icons@0.6.0`（i18n/preset + 全量通用组件 + 报文查看器 hex/render 套件 + 图标体系），
旧本地 `src/frontend/src/components/ui` 组件 fork 已删除：业务统一深路径导入 `dingdong-ui/components/<域>/<组件>.vue`（避免根 barrel 拉入全部组件），仅保留 `components/ui/icon/*` 图标兼容转发层。

前端分层（单向依赖）：

```
components ──▶ stores ──▶ services/api/ipcApiService ──▶ adapterFactory
components ──▶ composables ──▶ services / stores                │
                                      ├─ tauriAdapter ──▶ tauriApi ──▶ invoke/listen
                                      └─ webDebugAdapter ──▶ HTTP/WS（仅开发浏览器）
```

组件可直接经 `ipcApiService` 调用后端，**禁止直接 `invoke`**；跨组件状态只经 store。

## 4. 命令

统一入口是 Makefile：

```bash
make install       # pnpm install + cargo fetch
make dev           # pnpm tauri dev（窗口 + Vite 热更新）
make dev-frontend  # 仅前端 Vite dev server（无后端）
# debug 构建默认开启 CLI 控制面（127.0.0.1:1421）：dingdong-cli 自动发现连接；
# DINGDONG_WEB_DEBUG=1 仍兼容旧用法（浏览器调试桥共用同一服务）
make build         # pnpm tauri build --bundles deb
make cli           # cargo build --release --manifest-path src/cli/Cargo.toml（dingdong-cli）
make mcp           # 同上构建 dingdong-mcp（MCP stdio server）
make test          # cargo test（backend + cli）+ vitest run（无测试文件时通过）
make lint          # cargo fmt --check + clippy -D warnings（backend + cli）+ eslint
make fmt           # cargo fmt（写回格式）
make type-check    # vue-tsc --noEmit
make check-size    # 单文件行数门禁
make verify        # type-check + lint + check-size + test
make bench         # 合成代理吞吐基准（3 runs，需 DISPLAY）
make bench-quick   # 合成基准冒烟（需 DISPLAY）
make bench-shop    # 电商靶站基准，按阈值判定（需 DISPLAY）
make bench-shop-quick  # 电商靶站冒烟（需 DISPLAY）
make ws-e2e-build  # 构建 debug 叮咚 + 靶站 release + ws-probe（WS 验收前置）
make ws-e2e        # 真实靶站 + 真实叮咚 + 调试桥的 WS 端到端验收（需 DISPLAY，不在 verify）
make clean         # 清理 target 与 dist
```

GitHub 自动发版：推送语义化版本 tag（`v*`，支持 `-beta` 等 prerelease）触发
`.github/workflows/release.yml`，自动构建桌面三平台 + Android/iOS + perf-shop 靶场
（压缩包 + GHCR 镜像）+ 桌面端 `dingdong-cli`（三平台）与移动端宿主 `dingdong-mobile-cli`（`mobile-cli` job，
四平台）并发 GitHub Release（Release Notes 附 CLI 产物说明）；tag 规则、Secrets、成本与已知限制见
[`doc/ai/构建测试与门禁.md`](doc/ai/构建测试与门禁.md) §8。

底层等价命令：

```bash
cd src/frontend && TAURI_APP_PATH=../backend pnpm tauri dev
cd src/frontend && TAURI_APP_PATH=../backend pnpm tauri build --bundles deb
cd src/frontend && pnpm run type-check
cd src/frontend && pnpm run lint
cd src/backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings
cd src/backend && cargo test
```

> Tauri CLI（≥2.12）默认只按 `src-tauri` 约定发现后端目录；本仓库后端在 `src/backend`，
> 直接调用 `pnpm tauri …` 必须带 `TAURI_APP_PATH=../backend`（在 `src/frontend` 下执行），
> Makefile 与 CI 已内置该变量。

运行时数据（均已 gitignore）：

| 内容 | 位置 |
|---|---|
| 工程文件 | 默认 `~/.dingdong/projects/<YYYY-MMDD-HHmmss>.ddproj`（目录与文件名模板可在工程设置修改）；单文件 ZIP，含 `project.yaml`、`config/*.yaml`、`state/repeater.yaml`、`data/dingdong.db` |
| 当前工程工作目录 | `app_data_dir()/projects/work/<uuid>/`（运行期权威副本，含 `session.yaml` 与 `config/` 项目级覆盖；保存/退出后清理，崩溃时启动恢复） |
| 工程用户设置 | `app_data_dir()/config/projects.yaml`（临时目录、文件名模板、自动保存间隔、自动备份开关与间隔、最近工程与展示数量） |
| SQLite | 当前工程工作目录 `data/dingdong.db` |
| 根 CA | `app_data_dir()/certs/ca.crt`、`ca.key`（内置固定 CA 落盘副本；被替换的旧 CA 备份为 `ca.crt.bak`/`ca.key.bak`） |
| 监听配置 | `app_data_dir()/config/proxy.yaml`（多条 `{host,port}`，桌面端与浏览器调试桥共享） |
| CLI 接入设置 | `app_data_dir()/config/cli.yaml`（`enabled?`/`listenHost`/`listenPort`/`remoteEnabled`/`remoteToken`，0600；含远程访问 token，**不进入设置包**；设置 → 工具 → CLI 接入） |
| CLI 运行时 bootstrap | `app_data_dir()/config/cli.runtime.json`（0600，`{version,host,port,token,pid,startedAt}`；服务启动写入、停止/退出清理；本地 `dingdong-cli` 自动发现） |
| 调试桥镜像 bootstrap | （仅 debug 构建）`src/backend/target/dingdong-web-debug.json`（0600，`{token,port}`；`DINGDONG_WEB_DEBUG_CONFIG` 可覆盖；Vite 开发中间件与 ws-e2e 使用） |
| 网络设置 | `app_data_dir()/config/network.yaml`（Burp Network 四页全部配置，含上游代理/SOCKS/TLS/客户端证书/DNS 覆盖，原子写回） |
| 用户级目标域 | `app_data_dir()/config/scope.yaml`（影响历史过滤、脚本与插件 passive 的 `InScope`，以及拦截规则 URL `Is in target scope` 与 WS「仅拦截 Scope 内消息」；项目级覆盖在工程 `config/scope.yaml`） |
| 用户级拦截配置 | `app_data_dir()/config/intercept.yaml`（项目级覆盖在工程 `config/intercept.yaml`） |
| 用户级流量日志配置 | `app_data_dir()/config/traffic.yaml`（录制开关 + 捕获过滤器；项目级覆盖在工程 `config/traffic.yaml`） |
| 用户级 Mock 配置 | `app_data_dir()/config/mock.yaml`（全局开关、规则、超时与规则上限；项目级覆盖在工程 `config/mock.yaml`；Go 脚本编译缓存在 `config/mock-script-cache/`） |
| 用户级会话管理配置 | `app_data_dir()/config/session.yaml`（含明文 token/cookie，不进入设置包；项目级覆盖在工程 `config/session.yaml`） |
| 用户级环境变量配置 | `app_data_dir()/config/environment.yaml`（简洁/高级双模式、变量与环境集合、替换作用范围，含明文变量值，**不进入设置包**；项目级覆盖在工程 `config/environment.yaml`；Go 脚本编译缓存在 `config/environment-script-cache/`） |
| 脚本库 | `app_data_dir()/config/request-filter-scripts.yaml` |
| 脚本编译缓存 | `app_data_dir()/config/filter-script-cache/` |
| 插件 | `app_data_dir()/config/plugins.yaml` 与 `config/plugins/<id>/`（含 `plugin.yaml`、`config.yaml`） |
| 插件编译缓存 | `app_data_dir()/config/plugin-cache/` |
| 界面设置 | `app_data_dir()/config/ui.yaml`（界面语言、报文等宽字体、会话入口显隐、重放自动跳转、新手引导完成标记、启动音效、界面主题 `theme`（light/dark）、底栏模块入口对齐 `toolbarAlignment`（left/center/right）、报文语法高亮 `syntaxHighlight`（默认开）、列表方法/状态码高亮 `methodHighlight`/`statusCodeHighlight`（默认开）、系统 WebView 原生右键菜单 `nativeContextMenu`（默认关）与状态栏流量心电图 `trafficMonitor`（`{enabled, intervalMs}`，默认开、5000ms，合法 1500–15000ms）、日期时间格式 `datetime`（`{mode, pattern}`，v5 起：auto=按系统时区与地区自动选格式（默认）/manual=固定模板，占位符 YYYY MM DD HH hh mm ss SSS SSSS A a，全站显示与导出文件名统一走 `stores/datetimeFormat`）；启动动画 `startupAnimation`（`{enabled, style}`，默认开、`modern`，三风格 modern/elegant/playful，与 `startupSound` 互斥）；启动 bootstrap 读取，保存即时生效） |
| 移动端身份 | `app_data_dir()/config/mobile.yaml`（`{version:1, nickname:{style,current,recent:[≤8]}}`：设备昵称风格与最近昵称，二维码 `&n=` 与弹窗展示共用） |
| 快捷键 | `app_data_dir()/config/shortcuts.yaml`（内置动作与插件动作绑定） |
| 防火墙放行标记 | `app_data_dir()/config/firewall.yaml`（`autoPromptedExe`：已自动弹过 UAC 的 exe 路径，不区分大小写；规则本身在系统防火墙，名 `Dingdong`） |
| 设置包 | 用户选择的任意路径（`.yaml`，`format: dingdong-settings`；不含证书/私钥、会话管理与环境变量明文配置） |
| 日志配置 | `app_data_dir()/config/log-settings.yaml` 与 `config/log-recording.yaml` |
| 应用日志 | stderr（开发时终端）+ 当前工程 SQLite `app_logs`（录制开启时批量写入）；启用文件 sink 后滚动写 `logs/` |

环境变量：`DINGDONG_DATA_DIR` 覆盖数据目录；
`DINGDONG_AUTOSTART_PROXY=1` 用于无 UI 验收，配 `DINGDONG_PROXY_PORT=8899` 时临时只监听
`0.0.0.0:8899`（不写配置文件），否则按 `config/proxy.yaml` 启动；
`DINGDONG_AUTOSTART_INTERCEPT=1` 自动开启拦截。默认监听 `0.0.0.0:8888`，可配置多条监听地址。
`DINGDONG_CLI=1|0` 显式开关 CLI 控制面（debug 构建默认开、release 默认关）；`DINGDONG_CLI_HOST`
/ `DINGDONG_CLI_PORT` / `DINGDONG_CLI_REMOTE` / `DINGDONG_CLI_TOKEN` 覆盖监听与远程访问配置
（远程需 `remoteEnabled` + ≥16 字符 token，否则仅绑定 loopback）。旧 `DINGDONG_WEB_DEBUG=1`、
`DINGDONG_WEB_DEBUG_PORT`、`DINGDONG_WEB_DEBUG_CONFIG` 保留为兼容别名（`DINGDONG_WEB_DEBUG_CONFIG`
覆盖 debug 构建旧格式镜像 bootstrap 路径，仅无 UI 自动化验收使用，避免覆盖 dev 实例 token）。
`DINGDONG_UPSTREAM_CA` 为代理上游 TLS 追加信任的 CA 文件（HTTP 与 wss 共用同一根证书配置），
不影响 replay 的独立 `reqwest` 客户端；`RUST_LOG` 控制后端日志级别（默认 info）。

## 5. 架构与数据流

```
Client ──▶ MITM Proxy (:8888/自定义) ──▶ Target
              │
              ├─ CaptureHandler ──▶ SQLite（单写线程）
              │        │  （拦截块后挂插件 preSend/postReceive 链，fail-open；
              │        │    写库后异步 annotate 打标）
              │        │
              │        └─ 请求命中规则 / 缓冲响应命中响应规则 / WS 数据帧
              │             ──▶ 内存队列 ──▶ UI Forward / Drop / Modify（30s 超时）
              │
              └─ Tauri events ──▶ tauriAdapter ──▶ stores ──▶ UI
                         └─▶ debug-only broadcast ──▶ webDebugAdapter（仅 21 个事件）
```

- 抓包 `request:captured` / `response:captured` 事件**不携带 body**；列表查询也不读 body，
  详情按需 `get_request`，响应先按 `Content-Encoding` 解压再 Base64。拦截队列快照
  `intercept:queueUpdated` 例外：其 `InterceptView` 携带 `body` / `requestBody` 供编辑；
  响应条目另有 `kind="response"` 与 `responseHeaders` / `responseBody` / `responseStatus`。
- 拦截配置 v2（`get_intercept_config` / `set_intercept_config`）分请求、响应两张规则表
  （左结合 And/Or、正则条件、禁用行跳过、空启用表=全拦截），WebSocket 方向与「仅拦截
  Scope 内消息」开关，以及请求/响应 Content-Length 自动更新；保存整体校验后写
  项目级 `config/intercept.yaml`。响应 Drop 返回合成 502；命中流式规则的响应不进入响应拦截。
- 高级过滤的「过滤设置 / Go 脚本」按 Apply 时当前页签互斥生效；弹窗外快速搜索、方法、Host、
  状态码分组在两种模式下都继续 AND。设置模式由前端执行元数据条件，再经 `filter_requests` 对
  当前已加载候选 IDs 异步执行正文搜索和 Scope；Go 模式只执行当前脚本，全停时零 IPC 直接通过。
  后端只返回匹配/失败 IDs，只有正文搜索或 Go 启用时才批量读 body。
- Scope 由「目标 → 目标域」显式保存，exclude 优先，影响历史过滤、脚本/插件 passive 的
  `InScope`，以及拦截规则 URL `Is in target scope` 与 WS「仅拦截 Scope 内消息」；Scope
  匹配只建模 http/https，WS 会话 URL 按安全等级归一化（ws→http、wss→https）后比对。
  Go 是受信任本地脚本而非沙箱，按源码哈希缓存并分批执行，不引入 Go 应用后端。
  编辑器使用库 `GCodeEditor`（Go 高亮），脚本库最多一条 enabled、允许全停；瞬态/未保存脚本 Apply 时清空库启用选择。
- 事件（30 个）：`request:captured`、`response:captured`、`proxy:statusChanged`
  （`{running, port, listeners:[{host,port,running}]}`）、`intercept:statusChanged`、
  `intercept:queueUpdated`、`request:updated`、`plugin:statusChanged`、`plugin:output`、
  `plugin:finding`、`traffic:entryPromoted`、`websocket:sessionCaptured`、
  `websocket:frameCaptured`、`websocket:sessionClosed`、`intruder:progress`、
  `intruder:finished`、`authz:progress`、`authz:finished`、`authz:targetsChanged`、`network:configChanged`、`network:credentialsRequired`、
  `replay:streamChunk`、`replay:streamEnd`、`project:statusChanged`、`pipeline:debug`
  （仅 listenLive 的 debug 节点，真实流量节点输出），以及并发测试 5 个
  `hammer:statusChanged` / `hammer:progress`（行含 id/vu/iteration/statusCode/length/
  durationMs/requestTime/responseTime/note/markColor/markNote/request/response）/
  `hammer:log` / `hammer:issue`（按类型去重）/ `hammer:finished`（total/success/failed/
  avgMs/maxMs/minMs/rps）。
- 前端请求事件 50ms 批量合并；响应事件可能早于批次到达，store 会暂存并在入表时合并。
  初始加载 1000 条，内存上限 2000 条，表格分页 50/100/200/500。
- WebSocket 历史为重放式三区布局（左栏上=会话列表、下=所选会话的消息帧、右=帧详情）：
  会话列表支持 URL/主机/路径搜索、刷新与清空，帧列表按会话经 `list_websocket_frame_feed(session_id)`
  分页（方向/类型过滤，50/100/200/500）；两表表头均支持点击三态排序（升→降→默认顺序，
  会话 `#/URL/状态/帧数/开始时间` 前端排序，帧 `#/方向/类型/长度/时间/标记` 经 SQL 白名单
  `sort/order` 字段整会话排序、默认 id 倒序），状态分别持久化 `websocket.sessions.sort` /
  `websocket.frames.sort`；自定义帧排序激活时实时帧不向首页前插。实时帧经事件仅在所选会话首页
  置顶追加（去重）；无选中会话不请求帧（后端 `session_id=0` 表示全量），切换会话清空帧详情并重载首页。
  详情按内容自动判定视图（可打印文本→原始/美化/十六进制，不可打印→仅十六进制），
  内置查找：文本高亮跳转，十六进制支持字节序列搜索（`48 65` / `4865` / `0x48 0x65`，
  不跨行）。
- 应用日志：tracing 事件经自定义 Layer（跳过 `dingdong_lib::logging*` 防递归）进有界
  channel（16,384），LogService worker 按录制开关门控、攒批（512 条/250ms）后经
  `Db::submit_logs` 走单写线程批量事务写 `app_logs`（每 64 批做容量治理，上限默认 64 万条），
  可同时滚动写文件（`logs/`，按天/按小时/不滚动）。录制状态持久化重启恢复；时长到时自动停止。
  **录制关闭期间的日志丢弃，不补写、不入库、不写文件。**
- 流量日志（Logger）：`requests.source` 与 `logger_captured` 标记 Logger 成员；页面只读、
  按 keyset 分页（`before_id`）读取已标记条目，可发送到重放器。来源三值：`proxy`
  （代理 HTTP 与 WS 握手，WS 身份由 kind 列承载）、
  `replay`（重放结果经 `replay/logger.rs` 写入，只进流量日志——主列表/站点地图/统计查询
  排除且不发 captured 事件；进入流量日志的条目（IncludeNow 带响应、Pending 提升、
  无响应的失败重放）发 `traffic:entryPromoted`）、
  `plugin:<名称>`（插件请求经代理时携带 `X-Dingdong-Plugin` 头，代理在拦截/判定/入库前
  剥头并归因，大小写不敏感，名称 trim/去控制字符/截 64）。捕获过滤器在请求阶段判定：
  仅请求条件的立即标记（IncludeNow）；含状态码/MIME/响应正文等响应条件时挂起（Pending，
  携带请求时过滤器快照），响应写库成功后提升并发 `traffic:entryPromoted`；请求条件不满足
  直接丢弃。来源条件支持 代理/重放/插件 三选项 + 插件名称精确匹配（忽略大小写）。
  清空/移除只把标记置 0，不删除 HTTP 历史。捕获过滤器仅设置模式（显示过滤器支持
  设置 + Go 脚本）；无 Burp 式容量上限与正文截断。
- 插件：Go 子进程长驻，支持**多文件源码**（manifest `files` 伴生 `.go`，与 entry 一起编译）；
  应用启动后异步启动所有 `enabled` 插件，action 入口对已启用但未运行的插件自动拉起
  （互斥串行，避免并发双进程）；工作区身份栏提供启用/启动/重试按钮。
  7 钩子按（priority, name）链式执行；实时钩子 200ms/链 1s，fail-open；encode 失败中止
  replay/Forward；passive 分批 100 条 / 32 MiB / 15s。前端 passive findings 只存内存，
  无列表 UI。右侧栏为插件入口导航（`ui.icon` 内置图标或首字符徽标），点击进入插件自掌控
  工作区：`ui.mode: inline` 用三文件 srcdoc，`ui.mode: static` 递归导入 `ui/` 并由 loopback
  静态服务以 iframe `src=` 直载（可承载 Vue/Vite 产物）；仅有 `configSchema` 时显示兜底
  配置表单。桥能力 getConfig/setConfig/call/log/copyText/saveFile/pickDirectory/pickFile/
  getDialogContext/closeDialog/sendToComparer（前后端双端桥脚本能力必须逐条对齐，有防漂移单测）。
  action 返回值 `data.ddDialog` 指令可让右键直接弹出宿主 GModal 插件弹窗（优先于
  openWorkspace），弹窗上下文经桥握手的 `dialog` 字段下发；弹窗按标题栏拖动换位
  （GModal `draggable`，基线+delta + 边界钳制，逻辑在 useModalDrag）。插件输出/错误
  与 UI `dingdong.log` 默认进全局日志（`target=plugin_output`/`plugin_ui`）。
  「发送到插件」按 manifest `sendTarget` 动作逐条枚举（`group` 渲染为二级菜单、
  `singleSelectionOnly` 过滤单选、`openWorkspace` 先导航、多选叶子右侧显示 `n/m 可扫描` 徽标），
  `send_request_to_plugin` 携请求完整快照 + `delivery{actionId,requestId}` 调 action；
  投递型交互由插件自建收件箱 + 普通 action 轮询。
- 站点地图：「目标 → 站点地图」按需经 `list_site_map` / `list_site_map_requests` 从全量
  历史聚合（只查 host/path 等元数据，不读 body），前端构建 域名→目录→URL 树；
  tab 激活或点刷新时拉取，无后台定时任务；右表单击行经报文详情弹窗查看完整报文。
- Mock（HTTP）：PreSend 插件之后、请求入库前按（priority, 列表序）取首条命中；五种 URL
  匹配（equals/contains/regex 全匹配/startsWith/endsWith）+ 可选方法（忽略大小写），
  全局开关关闭或规则禁用时不命中；不作用于 CONNECT 与 WS 升级。命中后 `requests.note`
  写 `[Mock] <规则名>`，照常入库、发 `request:captured` 并进流量日志。响应三模式：
  static/script 按 `delayMs` 延迟后合成响应，经 `finish_buffered` 走完响应拦截、
  PostReceive 插件、入库与 `response:captured`；forward 仅改写上游 scheme/authority/Host
  （历史 URL 保持原地址）。Go 脚本只写 `handle(MockRequest) (*MockResponse, error)`，
  每次命中起独立短进程，源码哈希编译缓存（`config/mock-script-cache/`），受
  `scriptTimeoutMs` 超时保护；脚本/编译错误合成 500 `text/plain`（含错误信息），
  转发目标非法合成 502。保存整体校验后原子替换内存快照，写工程级 `config/mock.yaml`
  （无工程写用户级）。
- 会话管理（Session Switcher，对标 Burp 插件）：会话/字段定义/方案/默认字段四类模型，
  配置经 scoped（`kind=session`）读写用户级 `config/session.yaml` 与项目级覆盖；激活全局
  唯一、禁用激活会话自动取消激活由后端强制。发送链路在 replay 执行内核挂点（重放与攻击
  共用 `execute_with_channel`，攻击 baseline 与变体统一经过），代理请求在捕获 handler
  的 PreSend 插件之后、Mock 与入库之前挂点；判定链为
  总开关 → 通道开关（重放/攻击各自，代理默认关）→ 作用域（none/targetScope/custom 前缀+路径边界）→
  存在启用激活会话；替换五位置 header/bodyJson/bodyXml/bodyForm/bodyUrlencoded，
  Header 有改无增、JSON 简化 path 设值、XML 元素文本设值、urlencoded 无则追加、
  multipart 按 boundary 切分，Content-Type 不匹配跳过、失败静默。报文解析五级降级
  （启用方案→未启用方案→启用字段→未启用字段→18 条内置默认字段），关键词预勾选；
  「从报文更新」四态 diff（更新/相同/新增/缺失）；YAML 导入导出含明文 token，
  **不进入设置包**。入口在底部工具栏【攻击】右侧（`dd-session`），可由
  设置 → 用户界面 → 显示与语言「显示会话管理入口」关闭（`config/ui.yaml`
  `showSessionEntry`，默认开），隐藏后快捷键进入自动降级到抓包页。
- 代理启用 hudsucker `http2`，客户端与上游连接均可协商 HTTP/2；自定义 upstream connector
  同时启用 HTTP/1.1 + HTTP/2。默认请求/响应全量缓冲；命中「HTTP → Streaming」规则或
  `Content-Type: text/event-stream`（SSE，不依赖规则表）的响应改为 tee 流式直通（规则/Scope
  命中按 Open-ended 空闲超时终止，仅 SSE 自动命中不设空闲截断；入库聚合上限 32 MiB，超出只
  截断存储不截断转发，客户端提前断开也会落库已流出部分），重放侧经
  `replay:streamChunk/streamEnd` 实时回显。
- WebSocket：握手（升级 GET + 合成 101 响应）入 HTTP 历史；全帧捕获入库
  `websocket_sessions` / `websocket_frames`（1 MiB 截断标记，列表不读 payload）；
  Ping/Pong/Close 控制帧永不拦截、始终直通（挂起期间继续转发保活）；Ping 端到端转发并捕获，
  与 tungstenite 本地自动 Pong 重复的对端 Pong 抑制二次转发（每 Ping 线上恰回 1 个 Pong）；
  收到 Close 手动转发后须继续下一轮 `stream.next()` 驱动本地 Close 回执发出（不可立刻 break）；
  会话收尾幂等（双向 Close 只落库/发一次 `websocket:sessionClosed`，否则活跃会话数重复扣减）；
  文本/二进制数据帧可进统一拦截队列做 Forward/Drop/Modify（30s 超时自动放行），
  修改经 `modified_frame`（text 明文 / payloadBase64）提交；WS 条目 `kind=websocket`。
  WS 上游与 HTTP 共用同一根证书配置，`DINGDONG_UPSTREAM_CA` 对 wss 生效。
- 设置：5 组 19 页（工具/项目/网络/用户界面/套件），目录按【全部】【用户】【项目】过滤，
  分组可折叠、搜索时自动展开；双作用域页（拦截规则/代理自动化/Mock/目标域/流量日志）页内切换
  用户全局与当前项目，项目级覆盖用户级，清除项目覆盖后回退用户配置；语言/字体与快捷键分别持久化在
  `config/ui.yaml` / `config/shortcuts.yaml`；设置包 YAML（`format: dingdong-settings`）导出用户/
  项目/全部，导入前整份预校验、失败逆序回滚且零改动；证书/私钥、最近工程与会话管理/
  环境变量/流水线明文配置不进入设置包。
- 测试靶标：`tools/perf-shop` 0.3.0 提供 `/api/ws/{echo,live,support,large,close,stats}`
  与「实时中心」「WS 实验室」页面；`ws-probe` 支持代理 CONNECT/ws/wss/自定义 CA。
  `make ws-e2e` 用真实靶站 + debug 叮咚 + 调试桥跑 42 项断言（不在 `make verify`）。
- 当前 IPC 契约共 **217 个命令、32 个事件**；CLI 完整能力注册表 **217 个命令**（`/capabilities`，覆盖全部 IPC；其中 **33 条 `localOnly`** 仅回环、远程拒绝 403 `local_only`）；浏览器调试桥只读白名单 **132 个命令**（排除
  `get_app_version`、`save_file_dialog`、`write_binary_file`、`delete_request`、
  `get_request_count`、`set_intercept_config`、日志写类命令 `save_log_settings`、
  `set_log_recording`、`clear_logs`，以及流量日志写类命令 `save_traffic_config`、
  `set_traffic_recording`、`remove_traffic_entries`、`clear_traffic`、`mobile_adb_install_ca`
  （写设备副作用）、`regenerate_mobile_nickname`（写昵称），以及网络写类命令 `save_network_connections`、`save_network_http`、
  `save_network_tls`、`save_network_dns`、`respond_network_credentials`，以及 Mock 写类/
  脚本执行命令 `save_mock_config`、`test_mock_script`，以及代理自动化写类命令
  `set_proxy_auto_config`、`proxy_auto_save_file`，以及工程写类命令
  `save_project`、`save_project_as`、`open_project`、`create_project`、
  `save_project_settings`、`clear_recent_projects`、`pin_project_configs`、
  `save_repeater_state`、`pick_directory`，以及设置写类命令 `save_ui_settings`、
  `save_shortcuts`、`save_scoped_settings`、`clear_scoped_project`、`export_settings`、
  `import_settings`，会话写类命令 `session_import_yaml`、`session_import_tab_yaml`
  （只读放行 parse/diff/apply/export/tab 导出），环境变量写类命令
  `environment_import_yaml`（只读放行 `environment_export_yaml`、
  `environment_test_script`），以及长图拼接写文件辅助 `stitch_png_chunks`，
  以及防火墙提权命令 `ensure_firewall_rule`（UAC 弹窗写操作），以及权限测试写类/
  导入导出/报告命令（`authz_save_*`/`authz_delete_*`/`authz_clear_*`/`authz_import_*`/
  `authz_export_*`/`authz_reextract_targets`/`authz_create_targets`；只读放行 6+6 个 list/get/test，
  `authz_start_run`/`authz_cancel_run` 作为测试动作放行），以及启动窗写类命令
  `finish_startup_splash`/`notify_startup_init_state`（只读放行 `get_startup_init_state`；
  `startup:init-progress`/`startup:splash-finished` 两事件仅原生窗内监听，不转发浏览器）
  ——工程、日志、流量日志、网络、Mock、代理自动化、会话导入、权限测试写操作、设置、环境变量导入与防火墙写操作均不桥接，
  浏览器端只读；流水线 9 个专用命令（校验/试算/注入/编译/探测/YAML 导入导出/手动执行/实时轨迹）全部放行）。
- **CLI 接入控制面**（同一 `web_debug` 服务）：开发构建默认开启（loopback `127.0.0.1:1421`），
  生产构建默认关闭、可在 设置 → 工具 → CLI 接入 显式开启；`dingdong-cli`（`src/cli`）本地自动
  发现 `config/cli.runtime.json`，远程需 `remoteEnabled` + ≥16 字符远程 token（`cli.yaml` 0600
  不入设置包 / `DINGDONG_CLI_TOKEN`），常量时间比较；无 Origin 的 CLI 请求走 217 条完整能力
  注册表（`web_debug/capabilities/`，全部 UI/抓包测试命令；33 条弹窗/系统副作用/工程生命周期/CLI 自身设置
  标记 `localOnly` 仅回环可用，远程 403 `local_only`），带 Vite Origin 的
  本机浏览器请求仍走旧 132 条只读白名单；远程请求禁止 Origin 且 Host 不限制；每次控制面调用写
  `cli_audit` 审计（command/source/ok/error_code/duration_ms，不记参数与 token）；能力清单由
  `GET /capabilities` 提供。三个靶场（pipeline-range/perf-shop/mobile-range）统一
  `/cli/v1/status|invoke`、`DINGDONG_CLI*`、dev 默认开/prod 默认关与远程 token 规则（见各仓文档）。
- **移动端 CLI 控制面**（`src/mobile` 子模块）：App 内 Dart `HttpServer` 默认 `17893`，同一 HTTP 契约
  `/cli/v1/status`、`/cli/v1/invoke`、`/capabilities`（51 条命令；9 条 `localOnly`：`cli_settings_get/save`、
  `generate_cli_token`、`get_cli_token`、`copy_cli_token`、`logs_export_device`、`logs_copy_entry`、
  `schemes_export_device`、`ca_copy_fingerprint`，远程 403）；debug/profile 默认开仅监听 `127.0.0.1`
  （ADB 转发回环免 token），release 默认关但可在底部「设置 → CLI 控制」显式开（已真机实测两者）；
  局域网远程需 `remoteEnabled` + ≥16 字符 token（Bearer 常量时间比较、缺失 401、错误/未开 403、带 Origin 403），
  请求体上限 8 MiB，审计写诊断日志 `source=cli`；宿主端 `src/mobile/tools/cli/`（Go 标准库
  `dingdong-mobile-cli`）支持 ADB 转发/局域网 `--endpoint/--token-file`、`install`（APK 自动查找+启动+探活）、
  `doctor --deep`、`connect/disconnect`、`routing/schemes/ca/logs/cli-settings`、`qr decode-image` 及
  `invoke/commands/schema`；首次 VPN 授权与系统证书确认须手机人工操作，`ca_ensure` root 优先自动安装否则
  返回 `needsUserAction`；`logs_list` 默认最新优先（`order=desc|asc`）；手动配置/连接允许省略 CA 指纹。
  完整 UI↔CLI 对账见 `src/mobile/CLI能力对账.md`，另见 `src/mobile/README.md`、`src/mobile/tools/cli/README.md`、
  `doc/使用/CLI.md` §8。
- 旧浏览器调试桥只转发 **21 个事件**；CLI `watch` 转发全部 **30 个事件**（额外含插件 3 个、`request:updated`、`network:credentialsRequired`、`network:configChanged`、`replay:streamChunk/End`、`project:statusChanged`）：`request:captured`、`response:captured`、`proxy:statusChanged`、
  `intercept:statusChanged`、`intercept:queueUpdated`、`websocket:sessionCaptured`、
  `websocket:frameCaptured`、`websocket:sessionClosed`、`traffic:entryPromoted`、
  `intruder:progress`、`intruder:finished`、权限测试 3 个（`authz:progress`/`authz:finished`/
  `authz:targetsChanged`）、并发测试 5 个（`hammer:statusChanged`/
  `hammer:progress`/`hammer:log`/`hammer:issue`/`hammer:finished`，只读转发）与流水线
  2 个（`pipeline:debug`/`pipeline:trace`）；
  攻击/并发测试 progress 高频且 payload 较大，浏览器端带宽与内存自担；
  插件/日志事件不会到浏览器。
- 完整命令/事件表见 [`doc/ai/IPC契约.md`](doc/ai/IPC契约.md)。

## 6. 硬约束

1. 后端只写 `src/backend/`；仓库不存在 Go 后端，不得重新引入。
2. 构建只用 Tauri（`pnpm tauri build` / `make build`）。
3. 前端包管理只用 `pnpm`，不生成 `package-lock.json`、`yarn.lock`。
4. 图标统一用 `dingdong-icons`（`@/components/ui/icon` 转发；SVG 唯一事实源在 `dingdong-icons`
   仓库，主仓不保存 SVG 副本）：品牌/领域图标用 `DdIcon` / `ddIconComponent`（保留品牌琥珀点缀）；
   通用控件图标用 `@/components/ui/icon/ddCompatIcons` 的 `dd-*` 兼容组件（混合图标保留点缀，
   纯点缀与语义状态图标单色跟随 `currentColor`）。业务组件禁止直接从 `@remixicon/vue` 导入；
   旧 `fas fa-*` 字符串只经 `utils/fasIconMap.ts` 兼容解析（83/91 已指向 `dd-*`，8 条缺口见
   [`doc/ai/图标缺口清单.md`](doc/ai/图标缺口清单.md)）；`utils/iconUtils.ts` 已删除。
5. `RequestItem` 等公共类型从 `@/services/api` 导入；`src/frontend/src/types` 是历史重复定义，
   不要新增引用。
6. 路径别名 `@` 指向 `src/`，改动同步 `vite.config.ts` 与 `tsconfig.json`。
7. Vite `base` 必须保持 `'./'`。
8. 前端跨组件状态只经 store，组件不自行持有共享状态。
9. 前端与后端交互必须经 `CommunicationAdapter` / `ipcApiService`，不在组件里直接 `invoke`。
10. TypeScript `catch` 中 `error` 是 `unknown`，访问属性前先做类型收窄。
11. Rust 异步写库走 `Db` 单写线程；不要在命令/handler 中另开写连接。
12. 跨 IPC 的 body 一律 Base64；列表查询不得读取 `requests.body` / `responses.body`。
13. 设置包导入必须整份预校验、失败逆序回滚且零改动；证书与私钥、会话管理与环境变量
    明文配置不进入设置包；工程文件内配置以工程级覆盖用户级。
14. 代码规模：全局 **≤500 行/文件**；Rust ≤400、TS/JS ≤350、Vue ≤400（`<script setup>` ≤200、
    `<style>` ≤250）、CSS ≤400、SQL/配置 ≤300；源码超限必须拆分；Markdown 超过 500 行仅
    `make check-size` 警告、不阻断（`doc/legacy`、`doc/img` 不扫描）；
    `file-length-baseline.json` 必须为空。
15. 修改后必须通过 `make verify`；打包变更还必须通过 `make build`。
16. CLI 接入/浏览器调试桥在 `web_debug` 模块（release 也编译，运行时受 `config/cli.yaml`/环境
    变量控制）：开发构建默认开启并仅绑定 loopback；生产构建默认关闭，仅可在设置页/环境变量显式
    开启。远程访问必须显式开启（`remoteEnabled` 或非回环监听地址）并配置 ≥16 字符远程 token，
    否则拒绝；33 条 `localOnly` 能力（弹窗/系统副作用/工程生命周期/CLI 自身设置）远程一律 403；控制面拒绝带浏览器 `Origin` 的请求（仅回环 + Vite 1420 的旧开发桥走只读白名单），
    不下发通配 CORS、不依赖 cookie；bootstrap/设置文件必须 0600 且退出清理。不得把 8888 代理端口
    当作 UI 数据 API。移动端 CLI 控制面同样遵守：debug/profile 默认开仅回环免 token，release 默认关可显式开，
    局域网远程必须显式开启并配置 ≥16 字符 token，9 条 localOnly 仅回环，拒绝带 Origin 请求，控制请求写 `cli` 诊断审计。
17. 现行文档统一放在根目录 `doc/`；`doc/legacy/` 冻结不编辑；移动/改名 `doc/` 或子目录必须
    同步 `scripts/file-length-limits.json` 的 `scan` / `exclude` 与所有文档索引，否则行数门禁
    会漏扫。
18. Go 脚本与插件是**受信任本地代码，不是沙箱**；不得在文档/UI 中宣称隔离，也不得运行
    不可信来源。
19. 应用自有运行时配置统一 YAML（不保留旧 JSON 读取）；工程文件格式变更必须提高
    `formatVersion` 并同步 `doc/开发/工程文件格式.md`。

## 7. 数据库

- 最终 schema 集中在 `src/backend/src/db/schema.rs`，不再使用独立迁移文件。
- 数据库结构版本用 `PRAGMA user_version` 记录（当前 3）；初始化时高于支持版本直接拒绝，
  低版本补齐后写回当前版本，禁止降级打开。
- 启动时 `CREATE TABLE/INDEX IF NOT EXISTS`，并 `INSERT OR IGNORE` 默认项目 `projects(id=1)`；
  不为旧库补列、不回填、不做启动期时间戳归一化。唯一例外：v3 的 `replay_records.seq`
  由 `migrate_replay_seq` 补列并回填 `seq = id`（持久发送序号，删除留空缺不重排）。
- 不提供旧库/旧品牌数据导入；工程数据只来自新建或打开 `.ddproj`。
- 列表 SQL 使用 `LEFT JOIN` 取最新响应且不选 body；详情才查 body。
- 新增字段：改 `schema.rs` + `RequestInsert`/`ResponseInsert` + 查询映射 + DTO，并补测试。

## 8. 常见陷阱

| # | 陷阱 | 正确做法 |
|---|---|---|
| 1 | 新增第二条通信层或直接 `invoke` | 走 `ipcApiService → tauriAdapter → tauriApi` |
| 2 | 用 npm / yarn 装依赖 | `pnpm` |
| 3 | 引入 FontAwesome / 图标字体 / 直接引 Remix 图标 | 用 `dingdong-icons` 的 `DdIcon` / `ddCompatIcons` 按需导入 |
| 4 | 从 `@/types` 或 `services/api/apiTypes` 导入 `RequestItem` | 从 `@/services/api` 导入 |
| 5 | 把 `base` 改成 `'/'` | 保持 `'./'` |
| 6 | `catch (e) { e.message }` | 先 `instanceof Error` 收窄 |
| 7 | 在列表 SQL 中选 `body` | 只查元数据，详情单独查 |
| 8 | 事件 payload 直接当嵌套对象读取 | `request:captured` 是平铺 DTO；必要时兼容 `payload.request` |
| 9 | 响应事件到达时请求尚未入列表就丢弃 | 用 `requests.ts` 的 pending 合并逻辑 |
| 10 | 认为 CA 装进系统目录 Chrome 就信任 | Linux Chrome 用 NSS 用户库（certutil），安装后重启浏览器 |
| 11 | 拦截转发时总是发送默认 `modified_response` | 只有用户实际编辑响应时才发送 |
| 12 | 对已解压的响应再次 gzip 解压 | 只认 gzip 魔数，不只看 `Content-Encoding` 头 |
| 13 | 升级 TypeScript 大版本 | 锁定 `~5.1.6`（与 vue-tsc 1.8.27 兼容） |
| 14 | v-model 对象双向 watch 回声 | 同步前做内容相等比较，相同则跳过 |
| 15 | 用 Chrome dev 验证就认为 UI 完成 | 生产是 WebKitGTK，卡片切换/弹窗需在打包产物实测 |
| 16 | 修改前后端契约只改一侧 | 同步 `tauriApi`、adapter、DTO、事件与文档 |
| 17 | 在已删除的生成绑定目录里找 API | API 在 `src/frontend/src/services/api/tauriApi.ts` |
| 18 | 把重放器当完整请求编辑器 | 原始/美化视图可文本编辑（Ctrl+D 删行、行号悬浮复制、软换行/换行符开关），Hex 视图可字节编辑；没有新建/导入或表单编辑 |
| 19 | 认为拦截规则保存不生效或仍是旧通配符 | `set_intercept_config` 整体校验后写 v2 配置并持久化；更高版本直接拒绝，不做 v1 迁移；默认空规则=全部拦截 |
| 20 | 用 `logs/` 找运行日志 | 只有启用文件 sink 且录制开启才写 `logs/`；否则看 stderr 或日志页 |
| 21 | 认为日志始终入库 | 录制关闭期间日志被丢弃，不补写 |
| 22 | 移动 `doc/` 后忘记门禁配置 | 同步 `scripts/file-length-limits.json` 与所有文档索引 |
| 23 | 以为根 CA 每次安装/升级都会重新生成，或按 RSA 假设实现证书逻辑 | 1.42 起根 CA 内置固定（ECDSA P-256，私钥随包分发），启动只物化/迁移（旧 CA 备份为 `.bak` 后覆盖）；不要恢复本地生成逻辑 |
| 24 | 认为调试桥会推送全部事件 | 浏览器旧桥只转发 21 个事件；CLI `watch` 转发全部 30 个事件；插件事件仍不到浏览器 |
| 29 | 以为 WS 101 响应会经过 `handle_response` | hudsucker 分流 WS 后 101 不经过响应处理器，握手捕获时合成 101 入库 |
| 30 | 想拦截 Ping/Pong/Close 控制帧 | 控制帧不进拦截队列（始终直通），但照常捕获入库；Ping 端到端转发并抑制与本地自动 Pong 重复的对端 Pong（每 Ping 线上恰回 1 个 Pong） |
| 31 | 拦截挂起期间停止读流等待裁决 | 等待裁决时须继续读流：Ping 立即转发、数据帧进 backlog，否则自动 pong 不刷出、连接断开 |
| 32 | 拦截队列快照里的 WS 帧 body 当明文 | WS binary 帧 body 是 Base64（`content_type=application/octet-stream`）；text 帧为明文 |
| 33 | 让客户端与上游端到端协商 WS 扩展 | `capture_handshake` 剥掉 `Sec-WebSocket-Extensions`：中间 tungstenite 不支持 permessage-deflate，协商出压缩帧会报 `Reserved bits are non-zero` 断流（Burp 同款取舍） |
| 34 | 把 `Sending after closing is not allowed` 当连接故障 | 双向共享 tungstenite 状态机，一方收到 Close 后另一方向的竞争写入会报此错；应视为良性跳过该帧继续读流；收到 Close 后须继续 `stream.next()` 刷出本地 Close 回执，双向 Close 的第二次 `finalize_session` 须幂等忽略（不重复落库/发事件） |
| 35 | 认为状态栏 WS 统计会自动跟库对齐 | 帧数由 `frameCaptured` 本地累加，会话总数/活跃数只在 `init`/刷新时取 DB 快照；会话事件须本地增减（`websocket.ts` 已处理） |
| 25 | 认为设置页已全部接后端 | 5 组 19 页全部真实（证书/拦截/代理自动化/Mock/重放/CLI 接入/目标域/流量日志/日志/工程备份/网络四页/代理监听/显示与语言/报文编辑器/快捷键/工程与临时文件）；双作用域页经 `get/save_scoped_settings` 写用户级或项目级；语言/字体/快捷键在 `config/ui.yaml`、`config/shortcuts.yaml` |
| 26 | 认为 passive findings 有 UI | 后端/API 有，前端只存内存最近 200 条，无列表 |
| 28 | 认为上游只支持 HTTP/1.1 | hudsucker 启用 `http2`，客户端与上游均可协商 H2；未命中流式规则的响应全量缓冲 |
| 36 | 以为 `DINGDONG_UPSTREAM_CA` 只影响 HTTP 上游 | 现同时用于 wss；新增/替换上游 connector 时必须同时挂 `.with_websocket_connector()` |
| 37 | 拦截开启时只 Forward c2s，忽略回显 | 服务端 s2c 回显也是数据帧，会再次进入拦截队列；测试/操作需两个方向都处理 |
| 38 | 用 release 二进制或靶站 CA 跑 `make ws-e2e` | 调试桥仅 debug 构建；经代理时 `ws-probe --ca` 应指叮咚 MITM CA，而不是靶站 CA |
| 39 | 删除/改名前端模块后 dev 窗口弹 Vite `ENOENT ... .vue` 覆盖层 | Tauri WebKit 持久磁盘缓存（`app_data_dir/WebKitCache`）会复用旧模块图：停 dev、删除该缓存目录与 `src/frontend/node_modules/.vite`、重启 `make dev`（目录大重构后首次启动同样可能触发） |
| 40 | 以为清空流量日志会删除 HTTP 历史 | 清空/移除只把 `logger_captured` 置 0；HTTP 历史、站点地图与 Scope 不受影响 |
| 41 | 把流量日志字段都当 camelCase | `RequestDto` 是 snake_case（`source`/`logger_captured`）；`TrafficConfig`、`TrafficPageDto` 是 camelCase |
| 42 | 认为捕获过滤器会回评历史或中途改配置立即生效 | 只对保存后的新流量生效；Pending 使用请求时的过滤器快照，清空后仍在途的响应可能重新提升 |
| 43 | 以为 `requests.source` 还区分 `websocket` | 已归并：`proxy` 涵盖 HTTP 与 WS 握手（WS 身份看 kind 列）；过滤器只提供 代理/重放/插件 三选项 |
| 44 | 在拦截/判定/入库之后再处理 `X-Dingdong-Plugin` 头 | 必须在 `handle_request` 入口（headers_to_map 后立即）剥头并归因，否则历史/上游会带上该头、重放历史时会被错误归因 |
| 45 | 以为重放流量会出现在主 HTTP 历史 | `source='replay'` 被主列表/站点地图/统计查询排除、不发 captured 事件，只经 `logger_captured` 进流量日志；进入流量日志的条目实时经 `traffic:entryPromoted` 推送流量日志页；详情 `get_request` 仍可按 ID 查 |
| 46 | 给 Android 显式设 `minSdk = 23` 求 Android 6 支持 | Flutter 3.47 最低支持 API 24，`MinSdkVersionMigration` 每次构建把 16-23 的显式值回写为默认；Android 6 登记为已知限制，不要绕过该迁移 |
| 47 | 分割线拖拽把每次 mousemove 的累计 delta 再加到当前百分比（越拖越快） | 用 `components/layout/composables/useResizableLayout.ts` 的「按下基线 + delta」算法；`ResizableSplitter` 提供 `resize-start`/`resize-end` |
| 48 | 给 `GModal` 传 `:width`/`:height` 却仍按 `size` 显示 | 运行时拼接的 Tailwind 任意值类不会被编译；`GModal` 已改为内联样式，不要再拼 `w-[...]` |
| 49 | 以为 § 位置仍是字段内偏移 | 现为**干净模板 UTF-8 字节偏移**（`field:"raw"`）+ `templateText`；不得与字段位置混用；后端 raw splice 后重新解析请求 |
| 50 | 用 `stripMarkers` 删除所有 § | 只成对 § 是位置，未成对 § 按字面保留；仅「Clear §」删除全部 § |
| 51 | 行号编辑器保留软换行 | 行号 gutter 必须配 `wrap="off"`（逻辑行=视觉行），只同步 scrollTop；横向滚动不同步 gutter |
| 52 | 删除攻击目标只删目标 | 目标级联删除其内存 runs/rows；有记录时确认；运行中禁止删除 |
| 53 | 全屏弹窗的关闭 X 放在右上角（与原生窗口关闭按钮同列，仅隔约 40px） | 全屏弹窗隐藏 GModal 自带 X（`:closable="false"`），关闭改放头部左侧带文字按钮（如攻击报文弹窗）；误点原生 X 会直接退出整个程序 |
| 54 | 在 GModal 里再开 GModal，内层按 Esc 会把外层一起关掉 | 内层弹窗用 `useNestedModalGuard` 计数，外层 GModal 绑定 `:close-on-escape="!nestedOpen"`（攻击配置弹窗做法） |
| 55 | 把 Java 侧 tun fd 号直接交给 Go 核心，或在 Java/Kotlin 侧 dup 后交给它 | Go 运行时裸关带 fdsan tag 的 fd 会留下残标，该号被回收复用（如 Surface fence）后触发 SIGABRT 整进程崩溃；必须由 Go 侧 `syscall.Dup` 出无 tag fd 交 sing-tun（`mobilecore.Start` 已内置），原 fd 只由 Java close |
| 56 | `withDefaults(defineProps<...>(), { placeholder: t(...) })` 引用局部变量 | `defineProps` 被编译器提升到 setup 外，dev 能跑但 `pnpm build`/`make build` 直接报 “cannot reference locally declared variables”；默认值改到模板回退（`placeholder || t(...)`） |
| 57 | 写 `.truncate { @apply truncate; }` 这类与工具类同名的选择器 | Tailwind 生产构建报 “circular dependency”（dev 不报错）；手写等效 CSS（`overflow/text-overflow/white-space`） |
| 58 | 从 `vue` 导入 `defineProps`/`defineEmits` 编译器宏 | 宏无需导入；导入会在 dev 终端打 “no longer needs to be imported” 告警 |
| 59 | 认为新增应用配置可以继续写 `.json` | 应用自有配置统一 YAML；旧 JSON 读取路径已全部删除，不要以兼容为名恢复 |
| 60 | 手工解 ZIP 改 `.ddproj` 里的 YAML 再塞回去 | manifest 记录 SHA-256，改动会导致打开被拒；应通过工程内 UI 修改并保存 |
| 61 | 打开/新建工程前不停代理、不 flush Repeater | 前端先 flush Repeater；后端停止代理/拦截、保存当前工程后再热切换，否则可能丢最后写入 |
| 66 | 以为打开/新建工程会重启应用 | 现为进程内切换数据库与项目配置并刷新前端；`tauri dev` 下重启会退出 tauri-dev 链并杀死 Vite，导致 `localhost:1420` 连接失败 |
| 67 | 把拦截规则条件写成通配符或忽略 And/Or | 条件是 Rust 正则（大小写敏感、无前后瞻/反向引用）；按行顺序左结合求值，首条启用行操作符忽略，禁用行跳过，空启用表=全拦截 |
| 68 | 以为流式响应也能响应拦截 | 响应拦截只在全量缓冲响应生效；命中 HTTP → Streaming 的响应直接放行 |
| 69 | 以为 InScope 判定会做 DNS 解析 | Scope 匹配用快照与缓存，不触发 DNS；需要解析目标 IP 的高级规则按不在范围处理 |
| 70 | 响应拦截后丢弃当成无响应 | 响应 Drop 向客户端返回合成 502，且该响应不写入 HTTP 历史 |
| 71 | 把 `kind=response` 队列条目的响应字段当请求字段 | 响应条目复用请求身份字段展示 URL/方法，真实响应用 `responseHeaders` / `responseBody` / `responseStatus`，编辑提交只带 `modified_response` |
| 72 | 局部提交拦截规则或 WS 开关 | 前端保存整份 `InterceptConfig`（请求/响应规则、WS、编辑选项），非法正则整体拒绝并保留旧配置 |
| 62 | 以为调试桥能保存/切换工程 | `project:statusChanged` 不转发；工程写命令与 `save_repeater_state` 不在白名单 |
| 63 | 继续生成/读取 `plugin.json` 作为新插件清单 | 插件清单一律 `plugin.yaml`；插件库 `plugins.yaml`、配置 `config.yaml` |
| 64 | 给 Intruder 重新加 localStorage 持久化 | 目标/记录/payload/资源池/设置/布局全部仅内存，退出即清空；不写 localStorage/工程 |
| 65 | 临时工程文件名用 UTC 或直接拼接后缀模板 | 模板经 `chrono::Local` 用宿主机本地时区渲染；模板只决定不含 `.ddproj` 的 basename，且需校验非法字符/保留名 |
| 73 | 把插件伴生 `.go` 当成可独立 `go build` 的完整程序 | entry 由宿主脚手架拼接；伴生文件必须 `package main`、无 `func main`/构建约束。验证用插件仓 `scripts/verify-go.py` + `testdata/scaffold/` 快照，不依赖本仓库检出 |
| 74 | 认为插件 UI 只能是 `index.html`+`style.css`+`script.js` | `ui.mode: static` 递归导入 `ui/**` 并经 loopback 静态服务直载，可放 Vue/Vite 产物；资源路径必须 `base: './'`，无 SPA history fallback |
| 75 | 把「发送到插件」当成每插件一个动作 | 按 manifest `sendTarget` 动作逐条枚举；`group` 渲染二级菜单；`singleSelectionOnly` 过滤多选、`openWorkspace` 先导航；无 sendTarget 的旧插件才回退单入口 |
| 76 | 在 sandbox 插件 UI 里直接读写 localStorage/剪贴板/触发下载 | iframe 无 allow-same-origin，是不透明源；经桥 `getConfig/setConfig/copyText/saveFile`，等 `dingdong-ready` 后再发请求 |
| 77 | 认为 `enabled=true` 就代表插件进程在运行 | 以 `status` 为准；应用启动会拉起已启用插件，`call_action` 也会自动拉起已启用但停止的插件，工作区身份栏可手动启用/重试 |
| 78 | 用裸 `powershell` 名 spawn 提权/查询进程 | 部分机器 PATH 被裁剪到不含 `System32\WindowsPowerShell\v1.0`，CreateProcess 直接 ENOENT（UAC 静默不弹）；一律用 `%SystemRoot%` 绝对路径，内层 `Start-Process` 同改 |
| 79 | 按 DisplayName 删除防火墙规则 | Windows 会为旧副本自动生成同名「Query User」规则；只按内部 Name=`Dingdong` 删除自己的规则，避免连带清除用户已授权的自动规则 |
| 80 | 无边框窗口里调窗口 API 报权限错误 | 自绘标题栏依赖 capabilities 的 `core:window:allow-*`（minimize/toggle-maximize/close/is-maximized/start-dragging）；`data-tauri-drag-region` 必需 `allow-start-dragging`，且只挂空白/标题区、按钮区绝不挂（否则按钮点不动） |
| 81 | 新增 UI 样式写死 hex/亮色颜色 | 主题经 CSS 变量调色板换肤（`tailwind.config.js` 全部色阶 var 支撑，亮/暗值在 `styles/theme.css`/`theme-dark.css`，`[data-theme="dark"]` 挂 documentElement）：样式一律用 Tailwind 色阶类或 `rgb(var(--c-族-阶))`，彩色徽章上文字用 `.text-on-accent`；品牌金/墨、用户标记色、截图与报告导出（恒亮色）保持常量；禁 `color-mix()`（WebKitGTK 不支持） |
| 82 | 认为自动识别的 SSE 也套用 Open-ended 空闲超时 | 仅规则/高级 Scope 命中的流式响应按 Open-ended 截断；仅 `Content-Type: text/event-stream` 自动命中不设空闲截断（默认 10s 会静默截断心跳稀疏/首包慢的 SSE） |

## 9. 变更工作流

### 新增或修改 Tauri 命令
1. 在 `src/backend/src/commands/` 实现并注册到 `lib.rs` 的 `invoke_handler`。
2. 在 `dto/` 定义返回结构（`serde::Serialize`，字段命名与前端约定一致）。
3. 在 `src/frontend/src/services/api/tauriApi.ts` 增加封装（该文件贴 350 行上限时，仿
   `filterTauriApi.ts` / `logTauriApi.ts` / `pluginTauriApi.ts` 先例：新建特性 API 文件 +
   基类链，只改三个 adapter 类的 extends 子句）。
4. 在 `tauriAdapter.ts` / `ipcApiService.ts` 暴露方法；必要时更新 `CommunicationAdapter`。
5. 如需浏览器调试桥，更新 `web_debug/whitelist.rs`；如需 CLI 完整能力，更新
   `web_debug/capabilities/` 注册表与 dispatch；同步 `web_debug/tests.rs` 与 capabilities 测试。
6. 更新 [`doc/ai/IPC契约.md`](doc/ai/IPC契约.md) 的命令表与计数、本文件计数；能力变化同步
   [`doc/ai/功能状态.md`](doc/ai/功能状态.md)。

### 新增事件
1. 在 `events.rs` 加常量，后端 `app.emit(...)`。
2. `tauriApi.ts` 增加 `listen` 订阅并解包 `event.payload`。
3. adapter 注册回调，store/composable 消费；如需调试桥，加入 `web_debug/server.rs`
   的 `EVENT_NAMES`。
4. 更新 IPC 事件表、事件计数与文档。

### 新增前端组件
1. 按 `components/` 子目录职责放置。
2. 图标用 `@/components/ui/icon`（`DdIcon` / `ddIconComponent`）或 `@/components/ui/icon/ddCompatIcons`；不再从 `@remixicon/vue` 直接导入，旧 `fas fa-*` 字符串兼容只经 `fasIconMap.ts`。
3. 类型从 `@/services/api` 取；状态放 store，逻辑抽 composable，样式用 Tailwind。
4. 新文件立即满足行数门禁。
5. 更新 [`doc/ai/前端模块.md`](doc/ai/前端模块.md)；占位/mock 在功能状态中标注。

### 新增或调整设置页
1. 在 `components/modules/settingsConfig.ts` 增加 `SettingItem`（`name/title/icon/component/scopes`），
   决定其出现在【全部】【用户】【项目】哪些标签下。
2. 页面组件放 `components/settings/`；双作用域页用 `ScopedScopeBar` + `useScopedSettings(kind)`，
   不要直接读写用户级 store 单例。新增分层配置类型需在 `settings/scoped.rs` 注册
   `ScopedKind` 并补用户/项目读写、清除与预校验。
3. 设置包字段同步 `settings/bundle.rs`（导出、预校验、导入应用与回滚）与
   `settingsTypes.ts`；写命令不进调试桥白名单，只读命令按需加入。
4. i18n 两侧同步 `settings.json` / `settingsPages.json`；`locale.spec.ts` 与
   `settingsSearch.spec.ts` 保持通过。
5. 更新 [`doc/使用/设置.md`](doc/使用/设置.md)、[`doc/ai/数据与配置.md`](doc/ai/数据与配置.md)
   与 [`doc/ai/IPC契约.md`](doc/ai/IPC契约.md)。

### 修改工程文件格式
1. 改 `project/format.rs` 的 `formatVersion`/字段/校验；旧版本读取必须保留或提供迁移。
2. 同步 `project/archive*` 打包/解包、`manager` 保存流程、`project.yaml` 文档与示例。
3. 补格式/校验/恢复/兼容测试；更新 [`doc/开发/工程文件格式.md`](doc/开发/工程文件格式.md)。
4. 工程 DB 结构变更同时提高 `db/schema.rs::SCHEMA_VERSION` 并按数据库流程补测试。

### 新增数据库字段或表
1. 改 `db/schema.rs` 与相关 INSERT/SELECT。
2. 同步 `RequestInsert`/`ResponseInsert`、查询映射、DTO、前端 `RequestItem`。
3. 补 Rust 测试（schema/查询/导入）。
4. 更新 [`doc/ai/数据与配置.md`](doc/ai/数据与配置.md)。

### 新增文档
1. 放到 `doc/ai/`、`doc/开发/` 或 `doc/使用/` 对应层级；不要在根目录新增散落文档。
2. 更新 [`doc/README.md`](doc/README.md)、[`doc/ai/README.md`](doc/ai/README.md) 与本文件 §11。
3. 同一条事实只在一个文件展开，其他文件链接。

### 提交前自检
```bash
cd src/backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd src/frontend && pnpm run type-check && pnpm run lint
make check-size
make verify
cd src/frontend && TAURI_APP_PATH=../backend pnpm tauri build --bundles deb   # 涉及打包/后端改动时
```

## 10. 现状与已知缺口

- 版本 **1.49.0**（2026-12-26）。Rust 测试 **1294** 项（另 1 项 ignored）；前端 vitest **1378** 个有效用例（203 个 spec 文件）；靶站 cargo test **15** 项。
- 已实现：项目工程文件（`.ddproj`，ZIP + YAML 配置/SQLite/Repeater 状态；新建/打开/保存/另存为、
  临时工程、目录与文件名模板、SHA-256/`.bak`/锁/崩溃恢复、项目/用户配置分层；打开/新建为
  进程内热切换 + 前端刷新，带阶段/百分比进度遮罩）、
  MITM 抓包与多监听、历史/详情四视图、表格工具、高级过滤/Scope/Go 脚本、拦截队列
  （含 WS 帧 Forward/Drop/Modify/30s）、重放/报文编辑/响应对比、证书管理、站点地图、
  Go 插件系统（多文件 Go/7 钩子/右侧入口栏与插件自掌控工作区/inline 与 static 两种 UI/
  兜底配置表单/输出进全局日志/「发送到插件」按 `sendTarget` 动作逐条枚举并按 `group`
  渲染二级菜单，`send_request_to_plugin` 携请求完整快照 + delivery 调插件 action、
  action 返回值 `data.ddDialog` 指令弹宿主插件弹窗（GModal 嵌 iframe、可拖标题栏））、
  SQLMap 插件（独立仓库 `GitHubNull/sqlmapWebUIDDClient`，导入 `plugin.yaml` 使用：
  多文件 Go + Vue 3 静态 UI 七页工作区，连接 sqlmapWebUI 后端或本地终端执行，
  7 个右键动作、218 参数体系、query/form/Cookie/Header/JSON 注入点标记、会话 Header/
  规则管理、标题规则、去重与二进制过滤、活动日志导出，已对 VulnShop 靶场端到端验收）、
  日志页与日志设置、WebSocket 抓包与历史面板、状态栏流量心电图（发送蓝 L→R/响应橙黄 R→L、
  原地扫描描绘+余辉衰减、空闲零 RAF，默认 5s 采样按 0.5s 步进调 1.5–15s、可关闭）、
  流量日志（只读、捕获/显示过滤器、来源三值、发送到重放）、攻击（Intruder，全量对标
  Burp：4 攻击类型、§ 位置、7 种 payload + processing + 字符级 URL 编码、Resource pool
  三模式延迟/自动节流/池预设、九段 Settings、重试/baseline/auto-pause/重定向策略/攻击级
  HTTP Client、Grep 逐规则结果列与列显示配置）、编解码器（Decoder，对标 Burp 并增强：
  Base64/Base64URL、URL 全/组件、HTML 实体、Hex、Unicode 转义、QP、Gzip/Zlib/Deflate、
  JWT 解析、MD5/SHA-1/256/384/512/CRC32、可视化转换链、智能识别链、历史记录、
  「发送到编解码器」联动，纯前端零 IPC）、报文比较（Comparer，对标 Burp Comparer 并增强：
  词/行/字节三档对比、双侧多候选点选实时出结果、相似度徽标、字节档差异区间表、
  候选列表 Ctrl/Shift 多选与同侧/跨侧拖拽重排（`modules/comparer/useItemListDnd.ts`）、
  「发送到比较」联动可选请求/响应报文与左/右侧（工具栏 + HTTP 历史/流量日志/重放历史/
  攻击目标/并发测试结果/authz 基线右键 + 插件桥 sendToComparer，纯前端零 IPC）、会话管理（Session Switcher，对标 Burp 插件：
  会话/字段定义/方案/默认字段四类模型、五位置字段、重放/攻击/代理三通道自动替换（代理默认关）+ 手动替换、
  权限测试（全量对标 repeaterManger 越权测试子系统，九页签：测试/运行配置/判决规则/Scope/
  去重配置/API 规则/重放配置/测试信息/报告导出）：测试页对标 repeaterManger 主页
  （基准报文表 + 扁平越权记录（# 列按目标独立编号、时间精确到毫秒）+ 可编辑报文区，发送=按运行配置跑一次越权，
  越权记录经 `authz_list_all_results` 跨运行扁平查询，清空经 `authz_clear_runs`）、
  三种模式（多角色横向对比/垂直越权检测/ID 参数批量替换）+ 自动化测试（代理响应落库后
  经 总开关→启用会话→Scope（自定义通配条目 OR 叠加目标域）→运行时去重 门控自动建目标运行）、
  角色复用会话管理会话、匿名组合按基线字段全空做移除语义、
  三层判决（空 Body 专项/活跃规则组 AND/OR/相似度兜底 0.7）+ 默认相似度规则组
  （SIMILARITY>0.90，首次播种为可编辑 DB 行）、规则组颜色/备注/持久化（persistent 同步
  用户级 config/authz-rules.yaml，工程打开按条件全等去重合并回）、规则组 YAML 导入导出
  （与 repeaterManger 同 key 互导）、
  内容类型路由相似度与噪声归一化、判定四态色标（越权红/安全绿/待确认黄/错误灰，
  规则自定义色整行涂底）、
  重放配置（超时 1-120s/并发 1-10/重试 0-5/重试间隔/重放间隔/实时或批量入库，真实生效）、
  去重配置（6 策略链式 + FIRST/LAST/MIDDLE 保留 + PATH 兜底；storage=global 驻用户级
  config/authz-dedup.yaml）、API 提取规则（4 来源 × 4 方法 first-match-wins + 规则测试面板 +
  重新提取；global 驻 config/api-extraction-rules.yaml）、
  批量发送到权限测试（后端去重：批量内保留策略 + 运行时集合）、
  测试信息配置（标题/副标题/目标/入口/时间段/人员/截图随报告 base64 内嵌）、
  报告导出（HTML 自包含单文件/Markdown；cURL 复现命令 + 9 条 TC 用例参考；
  PDF 与 ERMR 加密容器为已知缺口）、
  配置与结果持久化 SQLite（schema v2 十表）、结果详情基线对比、
  入口默认隐藏经「设置 → 用户界面 → 显示与语言」开启（`config/ui.yaml` `showAuthzEntry`））、

  报文解析五级降级导入、从报文更新四态 diff、YAML 导入导出、作用域三模式）、网络设置（Burp Network 四页：连接/HTTP/TLS/DNS
  ——上游代理规则与链式代理、SOCKS5、DNS 覆盖、超时、TLS 版本/套件/客户端证书/证书记录、
  Basic/Digest/NTLM 平台认证与凭据弹窗、流式响应/100-Continue/重定向类型、HTTP/1 keep-alive
  与 HTTP/2 偏好；作用于代理、重放与攻击，保存试启失败回滚）、快捷键系统
  （应用内 capture 分发 + 设置-快捷键页录制/冲突检测/恢复默认 + 逐条系统全局热键
  tauri-plugin-global-shortcut + 插件 manifest `actions` 声明绑定；持久化
  `config/shortcuts.yaml`，默认 Ctrl+1..9 切换前九个模块、Ctrl+0 切换 Mock；浏览器调试桥/
  Wayland 全局降级）、
  移动端扫码代理配置（状态栏手机按钮 +
  `dingdong-proxy://` 二维码 + 局域网配对 6 位码广播 + CA 局域网下发端点 17890 + 8 个 IPC，移动客户端
  App 为子模块 `src/mobile`，Flutter、Android 优先，阶段 3 VPN 抓包
  转发已真机验收；设备昵称四种风格持久可换、二维码 PNG 导出带昵称与主机名）、开发浏览器调试桥。
- 会话管理（Session Switcher，2026-12 批）：全量对标 Burp 插件 sessionSwitcher——会话 CRUD/
  分组/启用/全局唯一激活、字段定义/方案/18 条内置默认字段（内置条目稳定 id
  `builtin:<位置>:<表达式>`、自定义 uuid，方案可关联字段定义与默认字段）、五位置字段（header/JSON/XML/
  form/urlencoded）、自动替换（重放 + 攻击 + 代理三通道，各自开关；重放/攻击默认开、
  代理默认关）+ 表单单次替换、
  报文解析五级降级导入（关键词预勾选）、从报文更新四态 diff、YAML 导入导出（含明文
  token/cookie，**不进入设置包**）、三页签（字段定义/方案/默认字段）子页签级 YAML 导入导出
  （合并去重、脏数据先自动保存、方案文件内嵌被引用字段并按内容键重映射 id）、
  作用域三模式（none/Scope/自定义前缀）。配置经 scoped
  双作用域（用户级 `config/session.yaml`，项目级工程内覆盖）。入口在【攻击】右侧，
  默认开启，可通过设置 → 用户界面 → 显示与语言 →「显示会话管理入口」隐藏
  （`config/ui.yaml` `showSessionEntry`），隐藏时快捷键进入自动降级到抓包页。
  代理通道覆盖经代理的 HTTP 请求（WS 握手路径不经过）；XML 仅支持简化路径子集
  （`/a/b/c`、`//a/b`，裸点号 `a.b.c` 等价 `/a/b/c`）；
  multipart 按 boundary 字符串切分；会话字段值明文存 YAML，导出前有敏感提示。
- 环境变量（2026-12 批，对标 Burp 插件 burp-environment）：底部工具栏【会话管理】右侧
  （`dd-environment`），简洁模式（单变量表，默认）与高级模式（Postman 风格多环境集合，
  当前环境下拉/新建/重命名/删除）随时切换；变量支持 3 类型（ALL/TEXT/NUMBER）、
  8 种自动更新（NONE/UUID/TIMESTAMP/SHA1_OF_TIMESTAMP/RANDOM_NUMBER/RANDOM_TEXT/
  INCREMENT_NUMBER/GO_SCRIPT）、长度/默认值/持久化/描述/启停，Go 脚本
  `func generate(v *EnvVar) (string, error)` 带默认模板与测试（10s 超时、4 MiB 输出）；
  `{{name}}` 替换作用范围 4 开关（历史/重放默认开，攻击/权限测试可选，流量日志不参与），
  代理 HTTP 与重放/攻击/权限测试执行链路挂点（代理在会话替换后执行、重放先于会话替换执行，WS 握手不经过）；
  YAML 导入导出兼容参考插件 `args` 格式并按名称去重跳过；经 scoped `kind=environment`
  读写用户级 `config/environment.yaml` 与项目级覆盖，明文值**不进入设置包**；
  替换语法、逐位置语义与限制见 [`doc/使用/环境变量.md`](doc/使用/环境变量.md)。
- 移动端 VPN 抓包转发（阶段 3，2026-11-05 真机验收）：VpnService 建 tun
  （`10.10.10.1/30`，路由 `0.0.0.0/0`）→ gomobile AAR 同进程 mihomo → `sing_tun`
  gVisor 栈 → HTTP CONNECT → 桌面代理。mihomo 以 fake-ip DNS（`198.18.0.1/16` +
  `dns-hijack any:53`）解析、`MATCH,all` 全量走 `dingdong` HTTP 代理；就绪以
  loopback `127.0.0.1:19090/version` 由 Go 侧 `Mobilecore.healthy()` 判定（Java 侧
  loopback 探测在 ColorOS 上被 VPN 路由层干扰）；回环豁免用
  `addDisallowedApplication` + `dialer.DefaultSocketHook→VpnService.protect` 双保险；
  核心构建标签 `-tags "cmfa with_gvisor"`（见 `tools/build_tunnel_core.sh`）。
  外部二进制 exec 方案已证伪（Android `Runtime.exec` 清扫子进程 fd，tun fd 无法传递）。
  隧道为应用级共享单例（`TunnelController.shared`）：页面销毁/返回不停止隧道（仅「断开」
  与系统撤销触发停止）；Activity 重建或冷启动时经 `stats` 采纳平台侧仍连接的会话，
  直接落在「连接」页（不重启、不重复 start）。
  已知限制：UDP/QUIC 不转发（浏览器回落 TCP）、仅 IPv4 路由、用户区 CA 仅能被信任
  用户证书的 App 接受。系统证书区支持三条路径：root 设备 App 内一键写入（remount
  或 tmpfs overlay，`nsenter -t 1 -m --` 前缀挂载全局可见——toybox 会继续解析
  命令行里的选项，必须 `--` 终止；overlay 不随重启持久；覆盖层内文件须
  `chcon` 回 `system_file` 否则普通 App SELinux 读取被拒；直写可能落进遗留
  overlay，persistent 按 `/proc/mounts` 实况判定）、桌面端
  ADB 一键装（`mobile_adb_install_ca`，userdebug/Magisk 设备；Android 14+ 非 root
  无 userdebug 则仍需用户区手动装）。系统区证书文件命名 `<subject_hash_old>.0`
  （MD5 原始 DER，Rust `cert::subject_hash_old_pem` 与 Kotlin `SubjectHash` 双实现）。
  双安装器已于 Pixel 4（Android 11 + Magisk v31.1）真机验收，七项真机修复见
  CHANGELOG 1.16.0 Fixed。
- 移动端扫码配置：二维码协议 `dingdong-proxy://v1/connect?h=<ip>&p=<port>[&ca=<url>]&fp=<sha256>[&n=<URL 编码昵称>]`
  （`fp` 为根 CA DER SHA-256 冒号分隔大写，与 `get_ca_certificate_info` 的 `sha256` 一致；
  不内嵌 PEM；`n` 可选，旧 App 忽略）；`get_proxy_qr_payload` 另返回
  `nickname/hostname/style` 与逐 IP 的 `links:[{ip,url}]`，链接仅在 `mobile/connect_url.rs`
  生成；`regenerate_mobile_nickname(style?)` 更换昵称（避开最近 8 个）后返回完整 payload。
  CA 端点仅 `GET /ca.crt`、TTL 30s、弹窗 20s 保活；`0.0.0.0`→局域网 IP
  由后端 `mobile/` 换算，回环监听 `url`/`links` 为空。
- PC 扫码弹窗：600px 双栏布局——左栏二维码白卡（边框+投影+扫码提示），右栏浅色昵称身份条
  （昵称/主机名/四种风格 chips/「换一个」）+ 信息卡列表（局域网地址下拉、连接串与 CA 指纹
  单行截断各带复制按钮）→ 按所选 IP 取
  `payload.links` 生成二维码（本地模板已删除）→「导出二维码」用隐藏深墨金卡片
  （昵称 + 主机名·IP:端口 + 512px 高纠错二维码 + CA 指纹前缀，html-to-image 3x PNG，
  文件名 `dingdong-qr-<昵称>-<ip>.png`）。
- 移动端扫码体验：CA 以指纹登记（`dingdong.caRegistry.v1`，PEM 按指纹分键）做前置判定——
  已装（现场 `checkPemInstalled` 复核）直达连接页、已下载离线复用不下载、指纹不匹配提示桌面端
  证书已更新；root 设备 PEM 就绪且 root 可用时**自动写入系统+用户证书区**（零点击，双写
  完全成功后轻提示并直达连接页，仅自动尝试一次，失败回退手动按钮/高级面板并停留结果
  对话框；非 root 设备保持手动经系统弹窗确认）；扫码历史
  （`dingdong.scanHistory.v1`，去重置顶、上限 50、默认首页 3 条 + 查看全部，
  搜索/排序/过滤）；相册扫码（image_picker）；最近历史与 CA 页重做为墨夜金钟深色主题。
- Windows 防火墙放行（`src/backend/src/firewall/`，v1.35 批）：Windows 默认启用系统防火墙会拦截
  入站 SYN（绑定成功但外部设备连不上代理/CA 端点，UI 无感知）。启动代理成功后前端自动检查一次
  （`get_firewall_status`）：规则缺失且该 exe 未自动弹过（`config/firewall.yaml` 标记 +
  会话内 guard）→ 自动执行 `ensure_firewall_rule(auto)` 弹一次 UAC，添加程序级 TCP 入站规则
  `Dingdong`（覆盖全部端口，代理与 CA 端点同时放行）；UAC 取消按「未放行」呈现且不再自动打扰。
  设置「工具 → 代理」页与手机连接二维码弹窗均有手动「添加/修复规则」按钮（exe 路径变化/取消后
  重试走 delete+re-add，按内部规则名 `Dingdong` 删除，不动系统为旧副本自动生成的同名显示名规则）。
  状态判断只查 `Get-NetFirewallRule` 的 Program 字段子串（大小写不敏感），
  不解析本地化文案；Linux/macOS 返回 `supported=false`。构造提权脚本用 PowerShell
  `-EncodedCommand`（UTF-16LE Base64）双层嵌套，不落 .ps1 文件（Windows 测试机上会被 AV 删除）；
  PowerShell 一律以 `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe` 绝对路径启动
  （外层 spawn 与内层 `Start-Process` 同步；PATH 被裁剪的机器裸 `powershell` 名直接 ENOENT，
  UAC 静默不弹——Windows 11 实机踩坑）。调试桥只桥接只读 `get_firewall_status`。
- 编解码器：中间态为 文本/字节 二态（`utils/codec/types.ts`），字节按 UTF-8 解释失败
  时保留字节态走 Hex 视图；算法全部 throw 由 store 逐步捕获显示；输入计算 300ms 防抖；
  历史仅存内存（上限 50）；「发送到编解码器」按钮在报文查看器库工具条（`GHttpMessageToolbar` 经适配层发送目标）
  （流量详情与重放器共用组件），经 `decoderStore.sendToDecoder` 切页。
- 攻击：三级模型「攻击目标 → 每次攻击配置（run）→ 该次报文」。左上目标表（紧凑单行过滤条、
  无复选框；删除目标级联删除其内存 runs/rows，有记录时确认），左下攻击记录 = 每次攻击配置
  （runNo 每目标递增不回收；模板/攻击类型/载荷摘要/Grep 列名快照；运行中显示进度），右侧目标
  模板编辑或 run 模板快照；载荷/资源池/设置收进配置弹窗。载荷用配置目标下拉选集（不再用集标签页），
  条目为虚拟滚动列表、添加/双击编辑均走弹窗（Paste/Load/Dedup/Clear 保留），预览为逐条整体面板
  （处理/编码前后对照、前 200 条）；资源池预设为表格，行内开关互斥表示当前生效池（打开即应用、
  关闭取消关联），单击行看详情、双击弹窗编辑；当前攻击区只读。位置 = 模板文本成对 §，发送**干净
  模板 `templateText` + raw UTF-8 字节位置**；后端按原始模板字节从后往前 splice 后重新解析请求
  （method/url/header 名/值/body 任意选区；未成对 § 按字面），baseline 也从模板解析；单变体
  破坏结构 → 错误行继续。编辑器带行号 gutter（`wrap="off"`），支持任意选区 Add §。攻击开始
  自动弹出全屏报文弹窗（结果表 + 报文详情，关闭不停止，可从记录行重开）；run/报文仅内存
  （5000 行 + 32M 字符预算，run 元数据保留、报文裁剪标记），**目标/settings/payload 集/
  资源池/列/布局/弹窗视图也全部仅内存**，退出软件或切换工程即清空，不写 localStorage/工程。4 攻击类型
  （Sniper/Battering ram/Pitchfork/Cluster bomb）由 `VariantIter` 惰性展开；payload 单集上限
  2 万、总攻击上限 20 万（前后端同逻辑校验）；执行复用 replay 共享内核（不写库不记流量）；
  进度经 `intruder:progress` 聚合事件（50ms/20 条）推送。「发送到攻击」入口：HTTP 历史工具栏/
  右键、流量日志分发目标、流量与重放报文工具栏（直连 `intruderTargetsStore`，经
  `getRequestDetail` 补全正文后去重）。已知简化见 [`doc/ai/功能状态.md`](doc/ai/功能状态.md)。
- 流量日志：只读（报文查看器与 Hex 不可编辑，空态仍显示查看器与可用查找栏）；来源为
  代理（HTTP + WS 握手）/ 重放（只进流量日志，主列表/站点地图/统计排除）/ 插件
  （`X-Dingdong-Plugin` 头归因）；捕获过滤器的来源条件支持插件名精确匹配，仅设置模式，
  显示过滤器支持设置 + Go 脚本；清空/移除只清标记；无 Burp 式 100MB 容量上限与 1MB
  正文截断；显示过滤器只作用于已加载条目。
- Mock：独立模块（入口与重放同级，快捷键默认 Ctrl+0）；规则 CRUD/启停/优先级/排序、
  五种 URL 匹配 + 可选方法、静态/Go 脚本/转发三种响应、全局开关、逐规则延迟、脚本超时与
  规则上限设置、JSON 导入导出（内部仍为 YAML）；命中照常入 HTTP 历史并以
  `[Mock] <规则名>` 标注；「发送到 Mock」支持 HTTP 历史单条/批量、流量日志分发目标与
  重放历史记录（经详情补全、剔除 `content-length`/`transfer-encoding`/`content-encoding`、
  最多 20 条）。静态响应编辑器经 `staticResponseMessage.ts` 与
  `messageBytes.parseMessageBytes` 做 raw/pretty/hex 往返。已知限制：Go 脚本每次命中起
  短进程（首次含编译耗时）、响应头用 map（重复头如多 `Set-Cookie` 折叠）、无拖拽排序/
  多配置集/Mock 独立事件；旧版本打开含 `config/mock.yaml` 的工程会忽略该文件。
- 并发测试（Hammer，对标 TurboHammer）：独立模块（入口与重放同级）。Rust tokio 引擎
  （VU worker 共享有界队列、连接池预连接、HTTP/1.1 管道批量先写后读、Blast 首批公平
  份额全排干、每请求超时、停止关闭队列排空退出）+ Go 脚本宿主子进程（main.go 胶水 +
  `hammer/hammer` API 包 + 用户 `Attack()` 三件套，stdlib only，源码哈希编译缓存于
  `config/hammer-script-cache/`）；脚本以 `hammer.SetConcurrency/SetPipeline/SetTimeout/
  SetBlast/SetBlastDelay` 声明引擎配置，`hammer.Queue(req, cb)` 排队，回调按响应设
  `MarkColor/MarkNote`、`MarkIssue` 按类型去重。11 内置模板；前端配置面板（报文编辑 /
  脚本编辑器 / 模板下拉 / 协议端口 / 粘贴智能解析 curl 与原始报文）、8 列实时结果表
  （虚拟滚动、排序、过滤、行背景标记、详情弹窗、自动跟随）、统计栏（总数/成功率/
  avg/max/min/RPS）、HTML/MD 导出；结果 FIFO 10 万行全内存、日志环形 500 条，退出/
  切工程清空；「发送到并发测试」覆盖 HTTP 历史右键、流量日志分发目标、重放历史。
  已知限制：仅 HTTP/1.1（无 HTTP/2，与原版一致）；Go 宿主为受信任本地代码非沙箱；
  单次运行一个。
- WebSocket 验证：14 项无头 E2E（握手/帧/截断/拦截/超时/backlog/扩展剥离/并发/Close 回包/Ping-Pong 去重）纳入
  `cargo test`；`make ws-e2e` 真实靶站 42 项断言（含 wss、双向 Modify、扩展头和实时推送）。
  `tools/perf-shop` 0.3.0 的 WS 场景仅面向本机、无鉴权，不得公网暴露。
- 设置：5 组 19 页（工具：代理/拦截规则/代理自动化/Mock/重放/CLI 接入；项目：目标域/流量日志/日志设置/
  工程备份；网络：连接/HTTP/TLS/DNS/证书管理；用户界面：显示与语言/报文编辑器/快捷键；
  套件：工程与临时文件），全部接真实 IPC；侧栏【全部】【用户】【项目】标签过滤目录、分组可折叠、
  标签行右侧【全部展开】【全部收缩】，搜索与标签叠加过滤；双作用域页（拦截规则/代理自动化/
  Mock/目标域/流量日志）页内切换用户全局/当前项目，项目级覆盖用户级，清除项目覆盖后回退
  （`get_scoped_settings` / `save_scoped_settings` / `clear_scoped_project`）；
  代理页编辑 `config/proxy.yaml` 监听地址并保存即重启监听；语言与字体持久化 `config/ui.yaml`，
  快捷键持久化 `config/shortcuts.yaml`；设置包 YAML（`format: dingdong-settings`）导出用户/
  项目/全部，导入先整份预校验、失败逆序回滚且零改动；证书/私钥与最近工程不进入设置包。
  拦截规则页与拦截面板规则弹窗共用 `get_intercept_config` / `set_intercept_config`，整份保存到
  当前工程 `config/intercept.yaml` v2，不控制总拦截开关。
  工程备份页控制开关与间隔（1–90 分钟，默认 15，最长 1.5 小时，写入 `config/projects.yaml`），
  后台每 15s 巡检，到期先按需保存再复制 `<工程>.ddproj.backup`（单文件覆盖，仅磁盘工程）。
  网络设置页内保存（整节提交）→ 试启失败回滚 → 落盘 `config/network.yaml` → 重建代理/重放
  客户端；平台认证挑战经 `network:credentialsRequired` 弹窗应答（120s 超时）。
  已知限制（平台能力，非缺陷）：rustls 无 TLS1.0/1.1、弱套件与 unsafe 重协商；无 PKCS#11；
  wss 上游不走链式代理/DNS 覆盖；SOCKS 仅 v5；重放/攻击经上游代理仅 Basic；
  SOCKS→HTTP 链式仅代理栈；「项目级 override」映射为全局；rustls `all` 与 `default`
  套件集一致；无 PKCS#12 样本自动化测试。
- 多语言：桌面 UI 全部界面文案经 vue-i18n（默认中文，设置 → 用户界面 → 显示与语言切换英文），词典按域
  分文件、deepMerge 组装，`locale.spec.ts` 保键位一致；原始报文/插件输出/后端错误不翻译。
- 主题与底栏布局（2026-12 批）：界面主题亮色（默认）/暗夜（墨夜金钟）双态，经 CSS 变量调色板
  重映射换肤（`tailwind.config.js` 全色阶 var 支撑 + `styles/theme.css`/`theme-dark.css`，
  `data-theme="dark"` 挂 documentElement；localStorage 提示位 `dingdong.theme-hint.v1` 仅供
  index.html 内联脚本消除首帧亮闪，权威源为 `config/ui.yaml` `theme`）；两个等价入口——顶栏右侧
  太阳/月亮分段按钮（`components/common/ThemeToggle.vue`，点击即存）与设置 → 用户界面 →
  显示与语言下拉（草稿+保存）；底栏模块入口组对齐 center（默认）/left/right 同页配置，
  也可按住模块组拖动按左/中/右三分区吸附（`useToolbarDragAlign.ts`，Esc 取消，<4px 视为点击），
  右对齐时帮助/关于/全屏/状态栏收放自动移到左侧，持久化 `toolbarAlignment`；
  截图与 HTML/MD 报告导出恒为亮色白底不随主题。
  组件用 `useI18n()` 的 `t`，模块级代码（store/纯 utils/被 spec 直接调用的 composable）
  用 `i18n.global.t`，模块级选项常量改为 `(t) => [...]` 工厂，惰性数据用 `label`+`labelKey`
  回退 + helper。
- 内置字体（2026-12 批）：Sarasa Mono SC 1.0.44（SIL OFL 1.1，400/600/700）为界面与报文
  全局默认，桌面经 `styles/fonts.css`（@font-face 族名 `Sarasa Mono SC Web` +
  `--font-sans`/`--font-mono` 变量，tailwind `fontFamily` 指向变量，全局禁连字防
  `!=`/`->` 变形；另将 `font-weight: 500` 显式别名到 Regular 字面——WebKitGTK/fontconfig
  对缺失 500 的匹配平台相关、可能误选 600 SemiBold，别名保证任何平台 500 都渲染为正常粗细），
  移动端经 pubspec `SarasaMonoSC` + `app_theme.dart` `appFontFamily`
  （9 处显式 TextStyle 逐一补齐，7 处 `monospace` 字面量收编）；报文字体默认栈
  `Sarasa Mono SC Web, Sarasa Mono SC, JetBrains Mono, Monaco, Consolas, monospace`，
  `ui.yaml` `version=3`——v1 旧默认栈与 v2 落盘的 `toolbarAlignment: left`（旧默认）
  仅在 load 与设置包导入时迁移（`migrate_legacy`），
  `replace` 不迁移（v3 下显式选回 JetBrains Mono 或左对齐保留）；
  v4：若 `startupAnimation.enabled` 与 `startupSound.enabled` 同开（旧文件），自动关
  `startupSound`（两特性互斥，UI 开关联动保证新配置不落入该态）；OFL 全文随包分发
  （桌面 `public/licenses/`、移动 assets）并在中英免责声明第三方段归属；
  截图导出（skipFonts）与渲染/插件 iframe 不用内置字体；包体 deb +约 29MB、APK 106→150MB（+44MB 实测）。
- 拦截：HTTP 请求、缓冲响应与 WS 数据帧共用内存队列/编辑/30s 自动放行；请求/响应两张
  Burp 式规则表（And/Or、正则、排序、启停）真实生效并经 `set_intercept_config` 持久化为
  项目级 `config/intercept.yaml` v2（缺失时继承用户级）；WS 有 c2s/s2c/仅 Scope 开关，
  Content-Length 自动更新可选；响应 Drop 返回 502，WS 控制帧（Ping/Pong/Close）永不拦截，
  流式响应不进响应拦截；`InterceptConfig.startup`（disable/enable/restore，默认 disable）
  决定应用启动时的拦截开关（对标 Burp Proxy settings，设置-拦截规则页三选一），
  工程切换仍恢复切换前运行态，不受 startup 影响。交互为 Burp 式内联编辑：选中条目后右侧报文查看器直接可编辑
  （复用报文查看器适配层 `HttpMessageSection` raw/pretty/hex），底部「恢复原状/丢弃/转发」，
  编辑后转发提交 `modified_request`/`modified_response`（body 走 bodyBase64 无损链路），
  无修改弹窗。
- 代理自动化（对标 Burp Proxy settings，`src/backend/src/proxy_auto/`）：① 响应修改规则
  9 开关（lol-html 引擎，hidden input 反隐藏/可选高亮、去 disabled/maxlength/JS 校验/
  全部 script/object、HTTPS 链接降 HTTP、去 Secure cookie 标记，仅 text/html ≤16 MiB，
  按原 Content-Encoding 解码-改写-重编码）；② HTTP 匹配替换规则表（7 Item × Regex/Literal：
  请求/响应头、请求/响应体、参数名/值、请求首行，预置 5 条全禁用 Burp 同款规则；
  body 类 ≤1 MiB 防 ReDoS；param 类作用于 query + urlencoded 体）；③ WS 匹配替换
  （c2s/s2c/both 三向，仅 Text 帧）；④ TLS 直通表（IpNet CIDR/显式正则/大小写不敏感精确
  三种 host 写法 + 可选端口，`should_intercept_tls` 命中走 hudsucker 原始隧道，无
  HTTP 历史；「握手失败自动加条目」为 30s 超时启发式）；⑤ Misc 杂项（对标 Burp
  Proxy settings > Miscellaneous：回客户端响应 HTTP/1.0 版本改写（仅 HTTP/1.x）、
  响应加 Connection: close、HTTP/1 入站补 Connection 头（默认开）、剥 Proxy-* 头（默认开）、
  剥 Sec-WebSocket-Extensions（默认开，关则恢复端到端扩展协商）、解压请求（默认关）/
  响应（默认开，入库即解压后字节）、抑制浏览器错误页（默认关=返回错误详情页）、
  不入历史（Burp 完全语义：跳过入库/事件/PreSend/PostReceive/passive 插件链，响应侧
  仍走哨兵 Pending 以应用 Misc/响应拦截裁决但不落库；支持仅 Scope 外）。请求类 Misc 挂收
  body 后、拦截判定前（拦截视图看到解压后内容）；响应类 Misc 挂全量缓冲后，流式响应跳过。
  请求类规则挂拦截放行之后、
  插件 PreSend 之前；响应类规则与响应修改挂响应拦截之后、插件 PostReceive 之前，
  Content-Length/Transfer-Encoding 在 persist 前统一收口。每层均有仅 Scope 门控开关。
  配置分层持久化（工程级 `config/proxy_auto.yaml` 覆盖用户级），整份校验原子替换；
  代理页工具栏有快捷入口弹窗，设置页有同名子页，共用同一编辑器（含 Test 试算与
  YAML 导入/导出齿轮菜单）。已知限制：流式响应不改写、TLS 自动加条目有 preconnect
  假阳性、无 SNI 回退 CONNECT authority、H2 首行用伪首行近似、WS 仅 Text/multipart
  参数不支持、body 类规则 1 MiB 上限；Misc 版本改写仅回客户端方向且仅 HTTP/1.x
  （hudsucker `normalize_request` 强制上行 HTTP/1.1，上行 HTTP/1.0 登记为平台限制）、
  流式响应不解压/不加 Connection 头、WS 握手请求不走 Misc 请求侧（扩展头选项除外）、
  keep-alive 不重复建模（见网络设置 HTTP 节）。
- 重放：发送/历史/三种视图编辑（原始/美化文本编辑 + Hex 字节编辑）/二进制正文/响应对比真实；
  重放目标（原始请求列表）与重放历史均支持表头点击三态排序（升序→降序→恢复默认顺序，按列类型
  比较，分别持久化 `repeater.original.sort` / `repeater.history.sort`；排序列隐藏或列配置重置时
  自动清除排序；拖拽列不误触排序；历史排序受控于 GTable `sortKey/sortOrder` + 列 `sortValue`）；
  重放目标默认按显示序号降序（最大/最新加入的目标置顶），显示序号为按条目创建时间（发送到重放
  时刻，`repeater-<ms>-…` 单调时间戳）分配的稳定编号（不随筛选、其他列排序或持久化数组顺序变化）
  且本身可排序；重放目标合并/inbox 消费按创建时间归一排序（旧状态乱序加载时自动修正），
  inbox 消费后清空防已删除目标重挂复活；
  「发送到重放」每次发送都新建条目（允许重复）：发送链路补全正文后换发前端唯一 id
  （`utils/repeaterEntryId.ts`，原始后端 id 存 `sourceRequestId` 供重放 DTO 的
  `original_request_id`），成功发送后底部工具栏目标入口闪烁 3 次（`stores/moduleFlash.ts`，
  重放/攻击/编解码器/比较/并发测试/Mock 的「发送到 X」共用）；设置 → 工具 → 重放可开启
  「发送后自动跳转到重放」（`config/ui.yaml` `repeaterAutoJump`，默认关），开启即切模块、
  选中并滚动定位刚发送的条目（经 `stores/repeaterEntry.ts` 的 pendingFocusId 传递）；
  编辑持久化到当前工程 `state/repeater.yaml`（跨机随工程迁移，不写回后端历史库）；
  历史删除/清空仅前端；发送只在重放工具栏；详情面板标题栏（含原「重放请求」「复制」按钮）
  已整体移除，内容区直贴面板边框；
  无批量/session、新建/导入。窗口分割布局仍存本机 localStorage。
- 插件：导入/启停/优先级/重载/配置/UI/日志真实；管理页为表格 + 只读元数据（无源码/
  配置/输出页签）；右侧入口栏 + 插件自掌控工作区；清单为 `plugin.yaml`，
  插件库 `plugins.yaml`、配置 `config.yaml`；
  passive findings 无前端列表；导入记录 SHA-256 但加载/启动不校验；非沙箱。
- 日志：录制/实时刷新/搜索/导出/滚动文件真实；录制关闭期间日志丢弃；DEBUG/TRACE 需
  `RUST_LOG`；导出上限 5 万行；搜索扫描上限 10 万条。
- 占位/Mock：HAR 导入导出、通用工具栏若干入口、
  `ToolsPanel`/`ToolbarPanel`（未挂载）；状态栏内存/时间指标未接入，现有统计来自前端缓存；
  `get_system_info` 的 memory/runtime/capture 返回占位零值。
- 帮助/关于（底部工具栏右侧）：帮助打开内置使用教程弹窗（7 章图文、中英双语、真实截图，
  `components/help/TutorialDialog.vue` + `assets/help/`，i18n 在 `help.json`；页脚
  「重看引导」按钮回放新手引导），关于打开软件信息弹窗（图标/真实版本号/免责/许可全文/
  仓库，`AboutDialog.vue` + `LegalDocDialog.vue`：全文经 `?raw` 直读仓库根 LICENSE /
  DISCLAIMER*.md，免责声明按界面语言选中/英文并以 Markdown-lite 渲染）；GModal 因此新增
  `resizable`（右下角拖拽，`useModalResize`）与 `maximizable`（页头最大化/还原，最大化时
  禁拖禁 resize、`transform:none` 抑制拖动偏移）两个 opt-in 能力，默认关闭对既有调用零影响。
- 新手引导与启动提示音（2026-12 批）：`UiSettings` 新增 `onboardingCompleted`（容器级
  serde 默认 false——旧配置升级后所有用户自动看一次；完成与跳过都持久化 true；
  帮助教程页脚重看为内存回放，不回写磁盘为 false）与
  `startupSound{enabled,preset}`（默认开 + `moyeBell`；白名单
  `moyeBell`/`clearDingdong`/`nightChime`，非法 preset 保存拒绝；随完整 UiSettings
  自动进入设置包导出/导入/预校验/回滚）。引导为 6 步（欢迎/启动代理/设置→网络→证书管理/
  HTTP 历史/拦截/重放，`components/onboarding/OnboardingTour.vue` + `useTourTarget.ts` +
  `tourSteps.ts` + `stores/onboarding.ts`），上一步/下一步/跳过/完成/Escape，遮罩只露出
  高亮目标且目标仍可点击；只导航不代操作（不自动启动代理/装证书/开拦截/发请求）；
  导航深链经 `stores/navigation.ts` 新增 `activeProxyTab`/`openProxyTab`/`openSettings`/
  `consumeSettingsRequest`；配置读取失败不自动弹，保存失败仅本次会话关闭并提示。
  启动音在主界面挂载且 `projectStore.init()` 成功后非阻塞播放；三预设为 5.3–6.0 秒
  舒展钟声/长尾（`services/audio/startupSound.ts` 纯 Web Audio oscillator/gain 实时合成，无音频资产/
  依赖/CSP 变化；`stores/startupSound.ts` 每个页面会话仅自动尝试一次，sessionStorage
  `dingdong.startup-sound-attempted.v1`，刷新/切工程/HMR 不重播、新进程可再播；
  suspended/resume 失败静默跳过）；设置 → 显示与语言提供开关/预设下拉/试听（试听独立于
  一次标记、允许总开关关闭时试听、快速试听不叠音）；IPC 命令/事件数量不变。
- 内置固定根 CA（1.42.0，2026-12-09）：证书与私钥编译期嵌入（`src/backend/assets/ca/`，ECDSA P-256，20 年有效期），启动时物化到 `certs/ca.crt`/`ca.key`（unix 0600）；检测到非内置/不成对/损坏的旧 CA 先备份为 `.bak` 再覆盖，一致则复用不重写；跨安装/版本/机器指纹不变，从 1.41 及更早升级需在设备上重装一次；私钥随包分发，仅授权测试设备信任。
- 未实现：批量重放/session、HAR 导入导出、工程加密、请求/响应保留策略、
  代理正文大小上限（流式存储聚合上限 32 MiB 除外）。
- 平台：上游/客户端均可协商 HTTP/2；Windows/macOS 证书安装代码已实现但未真机验证；
  当前只交付 Linux `.deb`。
- `Cargo.toml` 的 `rust-version = "1.77"` 与实际依赖要求（≥1.86）不一致，当前按 Rust 1.97.1
  验证；修正字段需单独评审。
- 迁移前的历史资料在 `doc/legacy/`，不得作为当前实现依据。legacy、性能报告存档与 CHANGELOG
  旧条目中的 `docs/` 路径是历史记录，保持原样。
- 完整功能矩阵见 [`doc/ai/功能状态.md`](doc/ai/功能状态.md)。

## 11. 文档索引

| 文件 | 定位 |
|---|---|
| `AGENTS.md` | 本文件，agent 权威说明 |
| `README.md` | 面向使用者：功能、安装、证书、数据路径、已知限制 |
| `CHANGELOG.md` | 版本历史 |
| `LICENSE` | GNU AGPL-3.0 开源协议全文 |
| `DISCLAIMER.md` / `DISCLAIMER.en.md` | 法律免责声明（中文 / 英文各自独立文档：授权范围、无担保、责任限制、第三方组件与子模块） |
| `doc/README.md` | 文档中心：AI/开发者/使用者三层导航与维护约定 |
| `doc/ai/README.md` | AI 参考入口、阅读顺序、事实登记表 |
| `doc/ai/项目概览.md` | 定位、版本、技术栈、仓库地图、模块清单 |
| `doc/ai/架构与数据流.md` | 运行时架构、抓包/拦截/重放/插件/日志数据流 |
| `doc/ai/后端模块.md` | 后端逐模块职责、关键文件、不变量 |
| `doc/ai/前端模块.md` | 十四模块、stores、composables、adapter 链、占位组件 |
| `doc/ai/图标体系.md` | DdIcon 图标体系（367 图标 / 10 组）、配色与尺寸约定、使用方式、新增流程 |
| `doc/ai/图标缺口清单.md` | 迁移后残留 RemixIcon 缺口与动态兼容入口登记 |
| `doc/ai/IPC契约.md` | 217 命令、32 事件、CLI 能力 217 注册表（33 localOnly）、调试桥 132 白名单与 21/30 转发事件 |
| `doc/ai/CLI能力对账.md` | UI↔CLI 全量对账矩阵、217 条命令真实调用结果、localOnly 清单与事件对齐 |
| `doc/ai/pipeline.md` | 流水线：节点图模型、双轨语义与挂点矩阵、内置算法/Go 节点、注入调试/帮助/YAML 导入导出 |
| `doc/ai/数据与配置.md` | 15 表/索引、数据路径、config 文件（含 ui/shortcuts/设置包）、环境变量 |
| `doc/ai/过滤与目标域.md` | 高级过滤、Scope/DNS、Go 脚本契约与限额 |
| `doc/ai/插件系统.md` | 插件 manifest、7 钩子、优先级链、协议、限额 |
| `doc/ai/日志系统.md` | tracing→worker→DB/文件、录制语义、查询/导出上限 |
| `doc/ai/功能状态.md` | 真实/部分/占位/未实现矩阵（验收单一事实源） |
| `doc/ai/构建测试与门禁.md` | Make 命令、测试、行数门禁、构建、基准 |
| `doc/ai/扩展工作流.md` | 新增命令/事件/组件/DB 字段/插件的步骤 |
| `doc/开发/README.md` | 人类开发者入口与文档地图 |
| `doc/开发/快速开始.md` | 环境、构建、运行、调试桥、首次抓包、验收 |
| `doc/开发/工程文件格式.md` | `.ddproj` ZIP/YAML schema、版本/校验/锁/备份/恢复 |
| `doc/开发/架构导读.md` | 叙述式架构与设计取舍 |
| `doc/开发/前端开发.md` | 前端分层、store、adapter、约定、常见坑 |
| `doc/开发/后端开发.md` | 后端模块、命令、DB、代理、证书、事件、测试 |
| `doc/开发/插件开发.md` | 插件教程、示例、decode/encode、多文件 Go、UI、调试 |
| `doc/开发/插件UI开发.md` | inline/static UI、Vue/Vite 工程、桥能力、收件箱模式 |
| `doc/开发/UI组件库.md` | `@dingdong/ui` 结构、接入、词条、图标、发布与主应用切换状态 |
| `doc/开发/测试与质量.md` | 两套测试、门禁、基线、MSRV |
| `doc/开发/性能基准.md` | 合成基准与 bench-shop 口径、阈值、报告 |
| `doc/开发/perf-shop.md` | perf-shop 电商靶站完整说明 |
| `doc/开发/路线图.md` | 1.0–1.9 时间线、缺口、后续候选 |
| `doc/使用/README.md` | 用户手册入口、界面地图、安全边界 |
| `doc/使用/快速开始.md` | 安装、监听、CA、代理、首次抓包、重放 |
| `doc/使用/工程文件.md` | 临时工程、新建/打开/保存/另存为、配置分层、跨机 |
| `doc/使用/攻击.md` | 攻击功能与“会话状态退出即清空”说明 |
| `doc/使用/并发测试.md` | 并发测试工作流、脚本 API、引擎行为、内置模板、仅内存与导出 |
| `doc/使用/权限测试.md` | 权限测试工作流、三种模式、三层判决、四态色标、规则组、已知限制 |
| `doc/使用/证书安装.md` | 下载页、Linux/NSS/Firefox、macOS/Windows、curl |
| `doc/使用/抓包与历史.md` | 多监听、历史表、详情四视图、导出/截图、站点地图 |
| `doc/使用/拦截.md` | 规则、队列、Forward/Drop/Modify、30s、规则限制 |
| `doc/使用/重放.md` | 发送、三种视图编辑、历史、响应对比、限制 |
| `doc/使用/Mock.md` | 规则语义、三种响应、Go 脚本契约/示例、导入导出、发送到 Mock、限制 |
| `doc/使用/流量日志.md` | 只读查看、捕获/显示过滤器、发送到重放 |
| `doc/使用/会话管理.md` | 会话/字段定义/方案/默认字段、自动与手动替换、报文导入/更新、YAML 导入导出、入口显隐 |
| `doc/使用/环境变量.md` | 简洁/高级双模式、变量表与自动更新（含 Go 脚本）、多环境集合、`{{name}}` 替换作用范围、YAML 导入导出 |
| `doc/使用/过滤与目标域.md` | 快速/高级过滤、Go 脚本库、Scope 语义 |
| `doc/使用/插件.md` | 入口栏/工作区、导入/启停/优先级、配置与全局日志、安全 |
| `doc/使用/日志.md` | 录制、搜索/级别/时间、导出/清空、录制门控 |
| `doc/使用/设置.md` | 5 组 19 页真实状态、用户/项目作用域、设置包导入导出 |
| `doc/使用/CLI.md` | `dingdong-cli` 接入：开发默认开/生产默认关、远程 token、命令速览、AI 工作流、安全建议；§8 移动端 `dingdong-mobile-cli` 与 App 控制服务 |
| `doc/使用/数据与路径.md` | 数据/证书/config/logs 路径、环境变量、备份迁移 |
| `doc/使用/常见问题.md` | CA、端口、日志为空、Go/插件编译、占位项 |
| `doc/performance/` | 代理性能基线报告存档 |
| `doc/legacy/` | 迁移前历史资料（仅供行为参考，索引见 `doc/legacy/README.md`） |
| `doc/img/` | 历史截图/设计图，仅服务 legacy 文档 |

根目录文档目录已由 `docs/` 更名为 `doc/`；历史归档中的 `docs/` 引用不再改写。
