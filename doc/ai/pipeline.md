# 流水线（pipeline）

> 2026-12-18 随 feat/pipeline 引入。对标 Node-RED 的可视化节点编排，在报文生命周期钩子上
> 串联编解码/加解密/变量提取/Go 脚本节点，解决「HTTPS 之上还有应用层加密」的场景：
> 显示前解密给用户看和改，发送前重新加密再放行（接收端只认密文）。

## 1. 模块入口与显隐

- 中文名「流水线」，内部代号 `pipeline`；顶级模块入口（与重放同级，全页卡片视图）。
- 默认隐藏：`ui.yaml` 的 `showPipelineEntry`（默认 false），设置 → 界面开关开启；
  全链：ui.rs 字段 → settingsTypes.ts → useUiSettings → DisplaySettings 开关 →
  moduleVisibility（隐藏瞬间停留在该页则回退抓包页）→ main.ts 启动恢复。

## 2. 数据模型（`src/backend/src/pipeline/model.rs`）

```
PipelineConfig { version: 1, enabled: bool, graphs: [Graph], scripts: [GoScriptDef] }
Graph  { id, name, hook, direction, enabled, nodes: [Node], edges: [Edge] }
Node   { id, kind, name, enabled, params: Map<String,Value>, position?, comment? }
Edge   { from, to }            // 仅定义执行顺序（拓扑），不承载数据
HookPoint = preSend | postSend | postReceive | preDisplay | postDisplay
Direction = request | response | both
NodeKind = extract | template | decode | encode | decrypt | encrypt | hash | goScript
         | inject | debug | comment
```

- 校验（`PipelineConfig::validate`）：限额（图 100 / 节点 200 / 边 400 / 脚本 100）、
  悬空/自环连线、环形连线（Kahn 拓扑）、GoScript 节点的 scriptId 引用必须存在、
  comment 节点禁止连线。
- `comment` 字段为每个节点自带的可选备注（随图导出）；`comment` 节点是纯便签
  （Markdown 文本存 `params.text`，无执行语义）。
- 存储：分层 YAML 第八类 `pipeline.yaml`（ScopedKind::Pipeline，用户级 + 工程级覆盖）；
  **不进入设置包**（图参数可能含明文密钥，与 session/environment 同口径）。
- Go 脚本定义随配置存储（`scripts` 数组，多文件 `files` 支持）；
  编译缓存在 `config/pipeline-script-cache/`（复用 filter_script 哈希缓存，
  协议盐 `dingdong-go-pipeline-v1`）。

## 3. 执行语义（`engine.rs`）

- 图级原子 fail-open：在报文副本上按拓扑序执行节点，任一节点失败 → 整图改动放弃、
  原文放行、记 warn 日志；禁用节点跳过。单钩子下多图按配置顺序依次执行。
  `comment` 节点不参与执行；`debug` 节点是穿透探针（不改报文）；`inject` 节点
  正常链中穿透，仅供 `pipeline_inject_run` 手动触发。
- 上下文 `ExecContext`：单次报文处理内跨节点共享变量表；extract 写入、
  其余节点参数内 `{{var}}` 展开（未定义保留字面，同环境变量口径）。
  **上下文不跨报文**（如「响应头密钥 → 下一请求」须用固定密钥或脚本外置存储）。
- 字段定位 `TargetSpec`：body（整体，raw 字节直通，hash 节点同样直接吃原始字节）/
  jsonPointer（复用 `session::json_path`，`.` 分段 + `key[0]`）/ formField / header /
  urlQuery（读写前先剥离 `#fragment`，写回时查询串落在 fragment 之前）；
  非 body 定位要求 UTF-8 字符串；写头跳过 host/content-length/transfer-encoding。
- 加解密输入输出编码：inputEncoding/outputEncoding = raw|hex|base64；
  缺省约定：解密 base64 入 raw 出，加密 raw 入 base64 出；body+raw 直接操作字节。
  SM2 加密拒绝空明文（libsm 空文会越界 panic）；unicode 编解码按 UTF-16 代理对
  （非 BMP 字符支持）；base64url 解码容忍 `=` 填充。

## 4. 内置节点

| 类别 | 算法 |
|---|---|
| 编解码 | base64/base64url/hex/url/html/unicode/gzip/zlib/deflate/brotli/zstd |
| 对称 | aes-128/192/256-cbc、aes-128/256-gcm（PKCS7/nonce12）、sm4-ecb/sm4-cbc |
| 公钥 | rsa（PKCS#1 v1.5、OAEP-SHA1/256；PEM 或 base64/hex DER）、sm2（hex/base64 原始密钥：公钥 04 前缀 65 字节、私钥 32 字节；cipherOrder c1c3c2 默认 / c1c2c3，内部经 libsm 原生 C1C2C3 重排） |
| 摘要 | md5/sha1/sha256/sm3（hex/base64 输出，可选 saveAs 存变量不写回报文） |
| 提取 | source=body/header/json/form/query + selector + 可选 regex（取第 1 捕获组） |
| 模板 | saveAs + template（`{{var}}` 展开） |
| 注入 | inject：种子报文（method/url/statusCode/headers/body/vars/direction），
  画布节点 `▶` 经 `pipeline_inject_run` 只跑该节点及下游子图并输出调试条目 |
| 调试 | debug：穿透探针，output=body/headers/vars/all、label、listenLive；
  `listenLive=true` 时在真实流量上经事件 `pipeline:debug` 推送节点输出（默认关） |
| 便签 | comment：`params.text` 纯文本/Markdown，不执行、无端口、禁止连线 |

crate 选型：aes 0.8 / cbc 0.1 / ecb 0.1 / aes-gcm 0.10 / rsa 0.9 / sm3 0.4 / sm4 0.5
（digest 0.10 · cipher 0.4 家族，与既有 des/md4/hmac 对齐）；SM2 加解密用 libsm 0.6
（RustCrypto 的 sm2 0.13 只有签名；Go 标准库无国密，且 GOPROXY=off 禁第三方 Go 模块，
国密必须 Rust 侧内置）。

## 5. 自定义 Go 节点（`go_node.rs`）

- 一次性进程，stdin 单 JSON、stdout 单 JSON（参照 environment 脚本协议）：

```go
// 输入
type NodeInput struct {
    Hook, Direction, Method, URL string
    StatusCode uint16
    Headers    map[string]string
    BodyBase64 string
    Vars       map[string]string
    Params     map[string]interface{} // 节点参数
}
// 输出：全 optional；bodyBase64/headers 改写报文，setVars 回写上下文
type NodeOutput struct {
    BodyBase64 string
    Headers    map[string]string
    SetVars    map[string]string
    Error, Stack, Log string
}
// 用户实现：
func transform(in *NodeInput) (*NodeOutput, error)
```

- 运行时模板预置 import：crypto/aes、cipher、rsa、x509、pem、base64、hex 等；
  panic 自动 recover 为 error 返回；默认超时 10s（节点参数 timeoutMs 可配，上限 30s）；
  源码上限 128 KiB；编译/执行基建复用 filter_script（GOPROXY=off、GOTOOLCHAIN=local、
  GOWORK=off、CGO_ENABLED=0、per-hash 锁 + 全局信号量）。
- Go 工具链缺失：`pipeline_go_available` 探测，前端脚本节点置灰提示。

## 6. 挂点与字节流（红线：线上/展示双轨）

> 历史包袱：代理层入库字节与转发字节同源（同一份 collected），所以流水线拆双轨——
> **线上副本**恒为密文，**展示副本**（拦截队列/历史/详情）为「显示前」图输出。

| 通道 | 发送前（preSend） | 显示前（preDisplay） |
|---|---|---|
| 代理请求 | `handler.rs` 会话/环境替换之后：仅当请求被拦截改包（`request_was_modified`）时执行，把编辑后的明文重加密回线上格式；图改写 URL 时同步移除旧 Host 头（图禁止写 Host），按新 authority 重建 | 拦截队列构建之前：产展示副本供编辑与历史入库；未改包时线上字节**逐字节直通** |
| 代理响应 | `response_flow.rs finish_buffered`：仅当响应被拦截改过（视图与展示副本不一致）时执行 | 同函数内：换入展示副本供响应拦截编辑，未编辑则恢复线上字节再入规则/插件链；`persist_and_emit` 增加 `view_body` 参数，入库展示副本、转发线上副本；若响应规则/PostReceive 在恢复线上字节后又改写了转发字节，入库改存最终转发字节（不存脱节的旧展示副本） |
| 重放/攻击/权限测试 | `replay/execute.rs` session 替换之后、重定向环之前（三通道共用内核自动覆盖）；图可改 URL（重解析） | 同函数响应段：PostReceive 插件之后作用于 `decoded_body`；`raw_body` 恒为线上原文 |

- 「接收后 postReceive」为展示链前段：代理请求（拦截/入库前）、代理响应
  （`finish_buffered` 换入展示副本前）、重放响应（插件 PostReceive 之后）均按
  「接收后 → 显示前」依次执行，只改写展示副本，线上未改字节仍逐字节直通；
  「发送后 postSend」「显示后 postDisplay」为**空挂点**（枚举/UI/文档留位，
  无自动触发点，可提前编排并用试算验证）。

> 已知限制：保存流水线配置会热刷新运行期快照，滞留在拦截队列中的条目仍持旧
> 配置生成的展示副本，放行时按**新**配置重加密——改密钥/改图前请先放行或丢弃
> 队列中的滞留条目。

### 待接入挂点清单（扩展时勿动引擎，只写薄适配器）

1. `replay/streaming.rs` 流式重放（独立路径，本期未接）。
2. hammer 并发测试（独立引擎 `hammer/engine.rs`，不经过 replay 内核）。
3. mock（规则匹配见线上字节；如需按明文匹配/改写再接入）。
4. 插件体系（插件链与流水线并存，顺序见 §7；插件消费流水线上下文未做）。
5. WebSocket 帧（`ws_handler.rs`）。

## 7. 与既有链的执行顺序

- 代理请求：拦截（展示副本）→ proxy_auto → 插件 PreSend → 会话替换 → 环境变量替换
  → **流水线 PreSend**（仅改包时）→ Mock → 入库（展示副本）。
- 代理响应：Misc/响应修改 → **流水线 PreDisplay 换入** → 响应拦截（编辑明文）→
  未编辑恢复线上字节 → proxy_auto 响应规则 → 插件 PostReceive →
  **流水线 PreSend**（仅改过）→ 入库展示副本 + 转发线上副本。
- 重放：插件 Encode/PreSend → 环境变量 → 会话替换 → **流水线 PreSend** → 发送；
  响应解压 → 插件 PostReceive → **流水线 PreDisplay** → 入库/展示。

## 8. IPC

配置读写走泛型 scoped 命令（`kind="pipeline"`：get_scoped_settings /
save_scoped_settings / clear_scoped_project，保存即 reload_kind 刷新运行期快照）。
专用命令 7 条（`commands/pipeline.rs`）：

| 命令 | 用途 |
|---|---|
| `pipeline_validate` | 整份配置校验（环/悬空/脚本引用/注释连线/限额） |
| `pipeline_test_run` | 试算：样例报文（不落库）跑单图，回逐节点步骤与最终报文/变量；可带草稿脚本库 `scripts`（未保存的 Go 脚本也能试算，缺省回退已保存配置） |
| `pipeline_inject_run` | 注入触发：`{graph, nodeId}` 从该节点起跑下游子图，回同试算 DTO；同样可带草稿脚本库 `scripts` |
| `pipeline_compile_script` | Go 脚本编译测试 |
| `pipeline_go_available` | Go 工具链探测（前端置灰脚本节点） |
| `pipeline_export_yaml` | 导出 YAML：`kind="graph"`（需 graphId，自动打包引用的 Go 脚本，`format: dingdong-pipeline-graph`）或 `kind="config"`（整份配置，`format: dingdong-pipeline-config`）；首行带明文密钥脱敏注释 |
| `pipeline_import_yaml` | 导入 YAML：自动识别单图/整份（兼容无 format 的 `graph:`/`graphs:`）；单图与现有图重复跳过、冲突重生成 ID 并重映射 scriptId；整份支持 `mode=merge|replace`；回 `ImportOutcome{kind, config, importedGraphs, skippedGraphs, importedScripts, skippedScripts}` |

事件 `pipeline:debug`（`PipelineDebugPayload`）：仅 `listenLive=true` 的 debug 节点在
真实流量执行时发出，含 graphId/graphName/hook/nodeId/nodeName/kind/label/output/ok/
durationMs/applied/message（Base64 正文）/vars/timestamp；调试桥白名单转发。

## 9. 前端

- `components/modules/PipelineModule.vue` → `components/pipeline/PipelineView.vue`
  （`PipelineToolbar.vue`：总开关/作用域分段/新建图/试算烧瓶/脚本库/校验/撤销重做/
  导入↑/导出↓/保存/清除项目级，全局 Ctrl/Cmd+S 保存、Ctrl/Cmd+Enter 试算；
  左右侧栏可折叠：分界边缘贴竖向把手 `PipelineSidebarToggle.vue`（平时透明，悬停侧栏
  或把手浮现箭头，GTooltip 显示「切换侧边栏」+ `PipelineShortcutHint.vue` kbd；
  `Ctrl/Cmd+Space` 切右栏；折叠态与导航器开关存 `stores/pipelineUi.ts` →
  localStorage `dingdong.pipeline-ui.v1`，缩放瞬态 `pipelineUi.zoom` 由画布视口同步）；
  侧栏：「流水线图」区头支持整区竖向收起/展开（`pipelineUi.prefs.graphsCollapsed`，
  收起后节点面板占满剩余高度）、一键收起/展开全部分组、跨钩子全局搜索过滤与
  「图管理」弹窗入口；每个钩子分组 `PipelineHookGroup.vue` 支持独立竖向折叠
  （`collapsedHooks` 持久化，折叠仍显示数量徽标）、组内独立搜索过滤与内部滚动条
  （`.graph-list` 限高 144px + `scrollbar-thin`），组内图条目右侧常驻启停开关与
  删除按钮（`remove-graph` 事件冒泡到侧栏统一 `GConfirm` 确认，仅删草稿并回退选中相邻图），
  双击图名可行内重命名（Enter/失焦提交非空名、Esc 取消，仅改草稿），长名省略号截断 +
  悬停 `GTooltip` 两行展示完整名称与「双击可重命名」提示；
  侧栏与分组样式外置 `PipelineSidebar.styles.css` / `PipelineHookGroup.styles.css`
  （`<style scoped src>`，守 400 行门禁；`.graph-name-tip` 须 `min-width:0;flex:1;overflow:hidden`
  保住 GTooltip `inline-block` 根节点内的文本省略）；
  搜索共用 `PipelineGraphSearch.vue`
  （**类名必须用 `graph-search__*`/`node-search__*` BEM 前缀**：全局
  `tailwind-controls.css` 有未加作用域的 `.search-icon{position:absolute;top:50%}` 与
  `.search-input`，同名会把图标定位到视口中线）；图管理弹窗 `PipelineGraphManager.vue`
  + `PipelineGraphManagerTable.vue`：顶部跨全部钩子全局搜索（页签显示 命中/总数），
  5 个钩子页签各自独立搜索过滤，表格支持打开（单击名称/双击行/打开按钮）、行内重命名、
  切换钩子/方向、启停、创建副本（图与节点换发新 ID 并重映射连线）、删除（GConfirm），
  全部仅改草稿；图级纯函数在 `graphOps.ts`；下方节点面板按 `nodeCatalog.ts` 的
  `NODE_CATEGORIES` 6 类折叠分组（触发与调试/数据与变量/编解码/加解密与摘要/脚本/注释），
  独立滚动，点击或拖拽入画布；
  右栏 `PipelineRightPanel.vue` 三页签：配置 `PipelineConfigPanel.vue`（图设置 +
  `NodeInspector.vue` 含 `?` 帮助/备注/删除）｜调试 `PipelineDebugPanel.vue` +
  `PipelineDebugEntry.vue`｜帮助 `PipelineHelpPanel.vue`；底部状态栏
  `PipelineStatusBar.vue`：左侧节点搜索 `PipelineNodeSearch.vue`（`Ctrl/Cmd+F`，
  `pipelineSearch.ts` 跨图匹配名称/备注/类别/图名，上限 30，上下键/回车选中后切图并
  `focusNode` 居中）+ 节点/连线计数；右侧缩放百分比、导航器开关、缩小/重设缩放(1:1)/
  放大/适应视图）。
- 画布 `GraphCanvas.vue`：@vue-flow/core（1.x）+ `@vue-flow/minimap`（导航器 `MiniMap`
  190×126，节点按类别色、可拖拽/缩放，开关跟随 `pipelineUi.prefs.showMinimap`）；
  **注意 TS 5.1.6 + vue-tsc 1.8 对
  vue-flow 的 Node/Edge 泛型会 TS2589 → vue-tsc Debug Failure 崩溃**，画布元素必须用
  本地结构子集（CanvasNode/CanvasEdge），不要让 vue-tsc 推断 vue-flow 泛型。
  画布右键菜单 `PipelineContextMenu.vue`（节点 7 项 / 连线删除 / 空白加节点·粘贴·
  全选·适应视图；「添加节点▸」子菜单按类别分组）；专属快捷键
  `useCanvasShortcuts.ts`（Delete、Ctrl+C/X/V、Ctrl+D、Ctrl+A、Esc、Shift 框选、
  Ctrl+滚轮、Ctrl/Cmd 与裸 +/- 缩放、`0` 或 Ctrl/Cmd+0 重设 100%（适应视图走状态栏
  按钮或右键菜单）、Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y）；
  组合逻辑：`usePipelineCanvas.ts`（编排，含 `focusNode` 居中）+ `useCanvasSelection.ts`
  （剪切板/选择/缩放 `zoomIn/zoomOut/resetZoom/fitCanvas`）+ `useCanvasMenu.ts`
  （菜单动作）+ `pipelineCanvasOps.ts`（纯函数）+ `canvasTypes.ts`/`canvasGeometry.ts`。
- 调试 `stores/pipelineDebug.ts`：试算/注入/`pipeline:debug` 事件统一生成编号条目
  （步进条目 + 最终输出，上限 300）；作用域 所有/已选节点/当前图 + 搜索；点击条目
  联动画布选中节点。
- 帮助 `helpDocs.ts` + `helpDocs{Zh,En}{Nodes,Concepts}.ts`：内置双语离线文档
  （11 种节点 + 钩子/变量/定位/密钥/Go 协议/快捷键），搜索 + 分类目录 + 阅读区。
- 导入导出 `PipelineTransferDialog.vue` + `usePipelineTransfer.ts`（单图/整份配置，
  明文密钥警告）；历史 `stores/pipelineHistory.ts`（配置级快照，上限 50，防抖 400ms）。
- 其余：`NodeInspector.vue`（按 kind 分参数表单，子组件 `NodeParams*.vue`）、
  `ScriptManager.vue`（脚本库弹窗 + 编译测试）、`TestRunPanel.vue`（试算弹窗，
  种子报文不落库，完成后投递调试并切调试页签）、`stores/pipeline.ts`
  （分层草稿/脏标记/双作用域/撤销重做/帮助定位，对齐 environmentStore）。
