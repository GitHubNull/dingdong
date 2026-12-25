# 流水线（pipeline）

> 2026-12-18 随 feat/pipeline 引入。对标 Node-RED 的可视化节点编排，在报文生命周期钩子上
> 串联编解码/加解密/变量提取/Go 脚本节点，解决「HTTPS 之上还有应用层加密」的场景：
> 显示前解密给用户看和改，发送前重新加密再放行（接收端只认密文）。

## 1. 模块入口与显隐

- 中文名「流水线」，内部代号 `pipeline`；顶级模块入口（与重放同级，全页卡片视图）。
- 默认隐藏：`ui.yaml` 的 `showPipelineEntry`（默认 false），设置 → 界面开关开启；
  全链：ui.rs 字段 → settingsTypes.ts → useUiSettings → DisplaySettings 开关 →
  moduleVisibility（隐藏瞬间停留在该页则回退抓包页）→ main.ts 启动恢复。

## 2. 数据模型（`src/backend/src/pipeline/model.rs` + `node_kind.rs` + `validate.rs`）

```
PipelineConfig { version: 2, enabled: bool, manualActivation: exclusive|multi(缺省), graphs: [Graph], scripts: [GoScriptDef] }
Graph  { id, name, hook, direction, enabled, nodes: [Node], edges: [Edge] }
Node   { id, kind, name, enabled, params: Map<String,Value>, position?, comment? }
Edge   { from, to, fromPort: u32 }  // fromPort 缺省 0 且不序列化（旧 YAML 逐字节兼容）
HookPoint = preSend | postSend | postReceive | preDisplay | postDisplay | manual
Direction = request | response | both
NodeKind = extract | template | decode | encode | decrypt | encrypt | hash | goScript
         | inject | debug | comment | hookIn | hookOut
         | function | switch | change | range | textTemplate | delay | trigger | exec
         | filter | timeRange
         | httpIn | httpResponse | httpRequest
         | split | join | sort | batch
         | csv | html | json | xml | yaml
         | fileWrite | fileRead                       // 共 37 种
```

- **钩子启用互斥**：每个自动 HookPoint（侧栏钩子页面）全局至多一张 `enabled=true` 的图，
  **不按 direction 细分**（同钩子 request/response/both 图也不能同时启用；需要双向
  由单图 `direction=both` 承担）。`validate()` 拒绝同钩子多启用；旧配置加载经
  `enforce_single_enabled_per_hook()` 迁移（保留配置顺序首张、其余停用并给 warning）；
  服务层 `enabled_graph(hook)` 取唯一启用图执行。用户级与工程级各自遵守（工程级
  整层覆盖用户级，运行时仅一份生效配置）。
- **手动执行钩子 `manual` 例外**：不受全局 `config.enabled` 影响；`is_live()=false`，
  不接入自动链路。启用互斥由 **`manualActivation` 激活模式**决定：
  - `multi` 多选激活（缺省，兼容旧配置）：可同时启用多张 manual 图，右键弹图选择框。
  - `exclusive` 互斥激活：同一时间至多一张 manual 图启用（启用新图顶替旧图；
    `validate()` 拒绝多张启用、`enforce_single_enabled_per_hook()` 归一保留配置顺序首张），
    右键直接执行该图。
  两处入口读写同一份 `pipeline.yaml`：流水线模块「手动执行」分组内的激活模式分段
  控件（草稿态，随「保存」落盘）与「设置 → 用户界面 → 手动流水线」区块
  （`useManualActivationSettings`，立即写用户级并同步未脏草稿）。
  `HookPoint::exclusive()` 区分自动钩子互斥；manual 互斥叠加 `manual_activation` 判定。
- 校验（`validate.rs`，保存/导入硬门禁）：限额（图 100 / 节点 200 / 边 400 / 脚本 100）、
  悬空/自环/重复 `(from,fromPort,to)` 连线、环形连线（Kahn 拓扑）、GoScript 节点
  scriptId 引用必须存在、comment 节点禁止连线、**hookIn 不能作为连线目标**、
  每图至多一个 hookIn/hookOut、**fromPort 越界**（按
  `node_kind::output_ports(kind, params)` 判定，switch 端口数 = 规则数+otherwise ≤ 8；
  **终点节点 debug/hookOut/comment 输出端口为空**，其出边一律按端口越界拒绝）。
- `comment` 字段为每个节点自带的可选备注（随图导出）；`comment` 节点是纯便签
  （Markdown 文本存 `params.text`，无执行语义）。
- **图边界锚点（hookIn/hookOut）**：每图至多一个、自动维护、不可删除（画布删除/
  剪切/副本与检视面板均已屏蔽）；hookIn 只出不进（单端口 0），hookOut 只进不出
  （无输出端口）。前端 `graphBoundary.ts` 在加载/导入/撤销/新建图时幂等迁移：
  清理终点节点非法连线 → 无名 debug 节点补默认名编号 → 缺锚点时补齐并按旧隐式
  语义等价接线（hookIn 接入所有原起点、hookOut 接入所有原事实终点——出边只到
  debug 的节点仍视为终点；已含锚点的图不重复接线）。
- 存储：分层 YAML 第八类 `pipeline.yaml`（ScopedKind::Pipeline，用户级 + 工程级覆盖）；
  **不进入设置包**（图参数可能含明文密钥，与 session/environment 同口径）。
- Go 脚本定义随配置存储（`scripts` 数组，多文件 `files` 支持）；
  编译缓存在 `config/pipeline-script-cache/`（复用 filter_script 哈希缓存，
  协议盐 `dingdong-go-pipeline-v1`）。

## 3. 执行语义（`engine.rs` + `engine_types.rs`）

- 图级原子 fail-open：在报文副本上按拓扑序执行，任一节点失败 → 整图改动放弃、
  原文放行、记 warn 日志。`comment` 节点不参与执行；`debug` 节点是穿透探针
  （不改报文，终点节点无输出端口）；`inject` 节点正常链中穿透，仅供
  `pipeline_inject_run` 手动触发；`hookIn`/`hookOut` 是图的边界锚点，本身不改报文。
- **入口语义（显式优先）**：图含 `hookIn` 时它是唯一播种点——只有从它出发的
  连线会被钩子报文激活，其余无入边节点整枝跳过（`active=false`）；
  无 `hookIn` 的旧图保持隐式语义（所有无入边起点都被播种）。
  `inject` 手动触发走 `downstream_subgraph`（子图内无 hookIn），不受显式入口影响。
- **激活传播（Main + Seq 双平面）**：Main 平面是共享工作副本的写权令牌，沿出边投递；
  无入边节点作为源以 Main 执行（显式入口时仅 hookIn）；无激活包到达的分支整枝跳过
  （`active=false`）；disabled 节点透传输入包到全部声明端口。Seq 平面是只读帧流
  （`SeqItem{message, vars}`），由 split/trigger/function/解析类多输出产生，
  只有 `join` 与 `batch(collapseToArray)` 能折叠回 Main 并写回；残余未归并 Seq
  运行结束丢弃（不写回、不报错）；**到达 hookOut 的残余 Seq 就地静默丢弃**
  （终点语义，不炸图；到达 debug 仍按「不支持序列输入」报错 fail-open）。
  多入边汇合：Main 合并为 1 个、Seq 按入边声明
  顺序拼接、Main+Seq 混合报错；多出边广播。限额：端口 8 / Seq 帧 1000 /
  Seq 总字节 8 MiB / 单次产出 64 帧。旧 11 节点恒单端口发 Main，旧图等价。
- 上下文 `ExecContext`：单次报文处理内跨节点共享变量表；extract 写入、
  其余节点参数内 `{{var}}` 展开（未定义保留字面，同环境变量口径）。
  **上下文不跨报文**（如「响应头密钥 → 下一请求」须用固定密钥或脚本外置存储）。
- 字段定位 `TargetSpec`：body（整体，raw 字节直通，hash 节点同样直接吃原始字节）/
  jsonPointer（复用 `session::json_path`，`.` 分段 + `key[0]`；类型化写入用
  `set_json_value`）/ formField / header / urlQuery（读写前先剥离 `#fragment`，
  写回时查询串落在 fragment 之前）；非 body 定位要求 UTF-8 字符串；
  写头跳过 host/content-length/transfer-encoding。
- 加解密输入输出编码：inputEncoding/outputEncoding = raw|hex|base64；
  缺省约定：解密 base64 入 raw 出，加密 raw 入 base64 出；body+raw 直接操作字节。
  SM2 加密拒绝空明文（libsm 空文会越界 panic）；unicode 编解码按 UTF-16 代理对
  （非 BMP 字符支持）；base64url 解码容忍 `=` 填充。
- **手动执行**（`PipelineService::run_manual_graph` / `pipeline_manual_run`）：
  要求 `hook=manual && enabled && direction 匹配`，**不看全局 `config.enabled`**；
  以 `TraceMode::None` 执行（不产出 steps、不发 `pipeline:debug`/`pipeline:trace`）；
  节点失败 `ok=false/applied=false` 且报文保持输入，no-op `ok=true/applied=false`。
  命令输入为 DB 持久化快照（不经插件 `decode_detail`、不含查看器本地未落库编辑），
  命令本身不写库/不发网/不发事件，但图内显式 `httpRequest`/`exec`/`file` 等节点会实际执行。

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
| 调试 | debug：穿透探针（终点节点，无输出端口），output=body/headers/vars/all、
  label、listenLive；`listenLive=true` 时在真实流量上经事件 `pipeline:debug`
  推送节点输出（默认关）；新节点自动命名「调试 #N」（图内自增、删除不复用），
  画布卡片尾部眼睛按钮直接切换 listenLive |
| 边界 | hookIn（接收钩子）：图入口锚点（唯一播种点，只出不进，卡片副标题显示钩子·方向）；
  hookOut（返回钩子）：图出口锚点（只进不出，右向出口图标，残余 Seq 静默丢弃）；
  每图至多一个、自动维护、不可删除，加载/新建时经 `graphBoundary.ts` 幂等补齐并等价接线 |
| 便签 | comment：`params.text` 纯文本/Markdown，不执行、无端口、禁止连线 |

crate 选型：aes 0.8 / cbc 0.1 / ecb 0.1 / aes-gcm 0.10 / rsa 0.9 / sm3 0.4 / sm4 0.5
（digest 0.10 · cipher 0.4 家族，与既有 des/md4/hmac 对齐）；SM2 加解密用 libsm 0.6
（RustCrypto 的 sm2 0.13 只有签名；Go 标准库无国密，且 GOPROXY=off 禁第三方 Go 模块，
国密必须 Rust 侧内置）。

## 5. 新节点（35 kind 中的 24 个扩展节点）

- 功能（`nodes_flow/nodes_switch/nodes_timing`）：`function`（Go 内联函数
  `func handle(msg *FnMessage) ([]FnOutput, error)`，独立协议盐
  `dingdong-go-function-v1`，FnOutput{Port,Drop,PayloadBase64,Headers,SetVars}，
  单输出改工作副本按 Port 发 Main、多输出按 Port 分桶 Seq、固定 8 端口）、
  `switch`（规则路由，端口 = 规则数+otherwise，stopAfterFirst）、`change`
  （set/delete/move，valueType=json 类型化写入）、`range`（scaleClamp/clamp/wrap，
  非数字原样通过）、`textTemplate`（模板写报文或变量）、`delay`（Main sleep 一次，
  Seq 逐帧且 ms×帧 ≤10s）、`trigger`（端口 0 原帧 + 端口 1 count 份副本 Seq，
  时间预算 ≤5s）、`exec`（不经 shell，退出码 0/非 0 两端口，stdoutTo var/body）、
  `filter`（condition 两端口 / dedupe 保留首次 ≤64 键）、`timeRange`
  （本地时间窗口内/外两端口，days 支持逗号与 `1-5` 区间、空=每天，end ≤ start
  跨午夜且 start == end 为 24h 窗口，Main/Seq 均支持；Main 分发 match 穷举，
  新增 kind 漏接执行器在编译期报错）。
- 网络（`nodes_net.rs` + `http_client.rs`）：`httpIn`（入口门卫：方向/方法/URL/
  statusMatch 命中与未命中两端口，纯判定不监听）、`httpResponse`（仅响应帧改写
  状态码/头/正文，请求帧透传；无短路伪造响应能力）、`httpRequest`（出站调用，
  rustls、不跟随重定向、不走系统代理、流式限额；2xx/非 2xx 两端口，
  saveAs/extractPointer/statusSaveAs/writeBack）。
- 序列化（`nodes_seq.rs`）：`split`（array/ndjson/lines/delimiter/chunks → Seq，
  注入 seq.index/count）、`join`（array/text/keyedObject 折叠回 Main，帧变量并集）、
  `sort`（稳定排序，缺 key 排最后）、`batch`（group 分组为数组帧 /
  collapseToArray 整体折叠回 Main）。
- 解析（`parse_{json,xml,yaml,csv,html}.rs`）：`json`（pretty/minify/extract/validate，
  many 顶层数组展开 Seq）、`xml`（toJson/fromJson/validate：属性 @name、重复子元素
  →数组、混合 #text、单根、深度 ≤64）、`yaml`（toJson/fromYaml/validate，many 多文档
  展开）、`csv`（parse/stringify，delimiter/hasHeader/trim，many 逐行成帧；新依赖
  `csv = "1"`）、`html`（CSS 选择器 text/html/attr 提取，all 全匹配成帧；新依赖
  `scraper`，不执行脚本不加载外部资源）。
- 存储（`nodes_storage.rs`）：`fileWrite`（绝对路径模板，body/var/template 内容，
  原子替换或 append，≤64 MiB）、`fileRead`（text/base64 读出到变量或报文，≤4 MiB）。
  exec/httpRequest/fileWrite 副作用不可回滚，建议放图末尾；试算仅对无副作用图安全。

## 6. 自定义 Go 节点（`go_node.rs`）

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

## 7. 挂点与字节流（红线：线上/展示双轨）

> 历史包袱：代理层入库字节与转发字节同源（同一份 collected），所以流水线拆双轨——
> **线上副本**恒为密文，**展示副本**（拦截队列/历史/详情）为「显示前」图输出。

| 通道 | 发送前（preSend） | 显示前（preDisplay） |
|---|---|---|
| 代理请求 | `handler.rs` 会话/环境替换之后：仅当请求被拦截改包（`request_was_modified`）时执行，把编辑后的明文重加密回线上格式（拦截改包以展示副本为基准，仅改头/URL 也保留展示明文正文）；图改写 URL 时同步移除旧 Host 头（图禁止写 Host），按新 authority 重建；图删除的请求头同步从线上移除 | 拦截队列构建之前：产展示副本供编辑与历史入库；未改包时线上字节**逐字节直通**；未改包但后续规则/插件/会话/环境改写了线上正文时历史改存最终线上字节（不存脱节旧展示副本） |
| 代理响应 | `response_flow.rs finish_buffered`：仅当响应被拦截改过（`modified_response` / 响应拦截实际改写，无展示图同样生效）时执行；图删除的响应头同步移除、状态码变化写回 | 同函数内：换入展示副本供响应拦截编辑，未编辑则恢复线上字节再入规则/插件链；`persist_and_emit` 增加 `view_body` 参数，入库展示副本、转发线上副本；若响应规则/PostReceive 在恢复线上字节后又改写了转发正文，入库改存最终转发字节（不存脱节的旧展示副本）；仅改头时展示副本仍有效 |
| 重放/攻击/权限测试 | `replay/execute.rs` session 替换之后、重定向环之前（三通道共用内核自动覆盖）；图可改 URL（重解析） | 同函数响应段：PostReceive 插件之后作用于 `decoded_body`；`raw_body` 恒为线上原文 |

- 「接收后 postReceive」为展示链前段：代理请求（拦截/入库前）、代理响应
  （`finish_buffered` 换入展示副本前）、重放响应（插件 PostReceive 之后）均按
  「接收后 → 显示前」依次执行，只改写展示副本，线上未改字节仍逐字节直通；
  展示链只回写正文（请求/响应头、URL、状态码的改写仅在试算或发送前链生效）；
  「发送后 postSend」「显示后 postDisplay」为**空挂点**（枚举/UI/文档留位，
  无自动触发点，可提前编排并用试算验证）。

**手动执行与绑定重放**（不在上表被动流内）：`manual` 图不参与代理/重放的被动钩子触发。
重放 `request_data.manualPipeline` 绑定（camelCase 优先，亦接受 `manual_pipeline`）
走严格 fail-closed 链路：仅 `SessionChannel::Repeater` 允许；`bodyDecoded=true` 在
插件 Encode 前拒绝；插件 PreSend → 环境变量 → session 替换之后执行绑定加密并跳过
被动 `preSend`；要求 outcomes 全部 ok 且 `applied=true` 且实际 url/headers/body 与输入不同（节点失败、同值改写等 no-op 均失败，改写出的 URL 必须可解析）；
命中流式路由在进入 `replay_streaming` 前拒绝（不写失败记录）；**加密成功前的一切
失败标记 `ExecuteFailure.sensitive`**，`ReplayService::replay` Err 分支跳过流量日志
`record_traffic` 与 SQLite `insert_replay` 并返回 `MANUAL_PIPELINE_BLOCKED:` 前缀
错误（错误不含明文）；加密成功后的网络失败按现有逻辑记录线上密文且不带前缀。
手动执行不依赖下方待接入清单。

> 已知限制：保存流水线配置会热刷新运行期快照，滞留在拦截队列中的条目仍持旧
> 配置生成的展示副本，放行时按**新**配置重加密——改密钥/改图前请先放行或丢弃
> 队列中的滞留条目。

### 待接入挂点清单（扩展时勿动引擎，只写薄适配器）

1. `replay/streaming.rs` 流式重放（独立路径，本期未接）。
2. hammer 并发测试（独立引擎 `hammer/engine.rs`，不经过 replay 内核）。
3. mock（规则匹配见线上字节；如需按明文匹配/改写再接入）。
4. 插件体系（插件链与流水线并存，顺序见 §7；插件消费流水线上下文未做）。
5. WebSocket 帧（`ws_handler.rs`）。

## 8. 与既有链的执行顺序

- 代理请求：拦截（展示副本）→ proxy_auto → 插件 PreSend → 会话替换 → 环境变量替换
  → **流水线 PreSend**（仅改包时）→ Mock → 入库（展示副本）。
- 代理响应：Misc/响应修改 → **流水线 PreDisplay 换入** → 响应拦截（编辑明文）→
  未编辑恢复线上字节 → proxy_auto 响应规则 → 插件 PostReceive →
  **流水线 PreSend**（仅改过）→ 入库展示副本 + 转发线上副本。
- 重放：插件 Encode/PreSend → 环境变量 → 会话替换 → **流水线 PreSend** → 发送；
  响应解压 → 插件 PostReceive → **流水线 PreDisplay** → 入库/展示。
  绑定重放：插件 Encode（仅非绑定 `bodyDecoded`）→ 插件 PreSend → 环境变量 → 会话
  替换 → **绑定加密图（严格，跳过被动 PreSend）** → 发送；无绑定路径完全不变
  （被动 PreSend fail-open）。

## 9. IPC

配置读写走泛型 scoped 命令（`kind="pipeline"`：get_scoped_settings /
save_scoped_settings / clear_scoped_project，保存即 reload_kind 刷新运行期快照）。
专用命令 9 条（`commands/pipeline.rs` + `commands/pipeline_manual.rs`）：

| 命令 | 用途 |
|---|---|
| `pipeline_validate` | 整份配置校验（环/悬空/脚本引用/注释连线/限额） |
| `pipeline_test_run` | 试算：样例报文（不落库）跑单图，回逐节点步骤与最终报文/变量；可带草稿脚本库 `scripts`（未保存的 Go 脚本也能试算，缺省回退已保存配置） |
| `pipeline_inject_run` | 注入触发：`{graph, nodeId}` 从该节点起跑下游子图，回同试算 DTO；同样可带草稿脚本库 `scripts` |
| `pipeline_compile_script` | Go 脚本编译测试 |
| `pipeline_go_available` | Go 工具链探测（前端置灰脚本节点） |
| `pipeline_export_yaml` | 导出 YAML：`kind="graph"`（需 graphId，自动打包引用的 Go 脚本，`format: dingdong-pipeline-graph`）或 `kind="config"`（整份配置，`format: dingdong-pipeline-config`）；首行带明文密钥脱敏注释 |
| `pipeline_import_yaml` | 导入 YAML：自动识别单图/整份（兼容无 format 的 `graph:`/`graphs:`）；单图与现有图重复跳过、冲突重生成 ID 并重映射 scriptId；整份支持 `mode=merge|replace`；**钩子启用互斥：导入启用图顶替同钩子既有启用图、单份 YAML 内同钩子多张启用图保留第一张；手动执行图默认不互斥，当前配置为互斥激活时同样顶替既有启用手动图**，回 `ImportOutcome{kind, config, importedGraphs, skippedGraphs, importedScripts, skippedScripts, disabledGraphs}` |
| `pipeline_set_trace` | 实时轨迹开关 `{enabled}` → 返回生效状态；开启后真实流量经 `pipeline:trace` 推送轻量轨迹 |
| `pipeline_manual_run` | 手动执行已保存 manual 图：`{requestId(数字或纯数字字符串), side(request\|response), graphId}`；直接读 DB 持久化快照（不经插件解码）→ 要求 `hook=manual && enabled && 方向匹配`（不看全局开关）→ 以 `TraceMode::None` 执行 → 返回 `{requestId,side,graphId,graphName,ok,applied,error,direction,method,url,statusCode,headers,bodyBase64,durationMs,outcomes}`；节点失败 `ok=false` 不抛错（返回输入原样），查找/校验错误抛 Err；命令不写库/不发网/不发事件（图内显式 httpRequest/exec/file 节点会执行） |

事件 `pipeline:debug`（`PipelineDebugPayload`）：仅 `listenLive=true` 的 debug 节点在
真实流量执行时发出，含 graphId/graphName/hook/nodeId/nodeName/kind/label/output/ok/
durationMs/applied/message（Base64 正文）/vars/timestamp；调试桥白名单转发。

事件 `pipeline:trace`（轻量轨迹，trace.rs `TraceGate` 门控）：`pipeline_set_trace` 开启后
真实流量（代理/重放）每钩子唯一启用图执行后推送；250ms 全局节流（被节流计入
`droppedRuns`），载荷含 runSeq/at/graphId/graphName/hook/direction/applied/durationMs/
droppedRuns/truncated/nodes[{nodeId,kind,active,ok,skipped,error,ports,framesIn,framesOut,
dropped,durationMs,atMs}]/edges[{from,to,fromPort,frames}]/failedNodeId——**不含
body/vars/headers**；关闭时一次 atomic load 零序列化零事件。试算/注入的轨迹不推事件，
直接由 `pipeline_test_run` / `pipeline_inject_run` DTO 新增字段 `edges`/`durationMs`/
`traceVersion` 与 steps/outcomes 的 `active`/`ports`/`atMs` 返回。

## 10. 前端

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
  6 个钩子页签（5 自动 + 手动执行）各自独立搜索过滤，表格支持打开（单击名称/双击行/打开按钮）、行内重命名、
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
- **手动执行与动态解密页签**：`stores/pipelineManual.ts` 仅内存保存 `{requestId}:{side}`
  成功结果（仅 `ok=true`；开始运行即清旧结果/作废旧令牌/递增 runToken，并发 later-wins）、
  查看器可见 requestId 引用计数与一次性激活令牌（仅运行完成时该请求可见才写，消费即
  清除；切走/卸载作废不重置结果；切换/重置工程 `resetAll`）。`components/pipeline/manual/`：
  `ManualPipelineRunDialog.vue`（全局单例；打开时拉 `get_scoped_settings('pipeline')` 的
  effective 配置筛 `hook=manual && enabled && 方向匹配`，展示作用域徽标/dirty 警告/保存
  当前草稿/项目覆盖提示，注明输入为 DB 快照与图内显式节点副作用）、
  `ManualBindingPickerDialog.vue`（显式选加密图；new 模式构造绑定重放条目经共享 inbox
  追加并通知/跳转，change 模式更换已有条目加密图）、`PipelineResultBanner.vue`（图名/
  侧别/耗时/已应用或未改动 + 清除结果 + 请求侧专用“发送到重放（编辑后重加密）…”）、
  `manualPipelineUtils.ts`（eligible 过滤、`resultToSyntheticMessage` 只读合成报文
  [清 `bodyDecoded`/`decoded*`、两侧按最终头重算 contentType、请求侧重算 URL 字段]、
  `buildBoundRepeaterRequest`）。只读查看器（历史/流量/详情 `ContentPanel` 传
  `allowManualPipeline`；重放/攻击/权限测试不传）：报文查看器适配层 `HttpMessageViewer`/`HttpMessageSection`（库 GHttpMessageViewer/GHttpMessagePanel extraViews 动态页签）
  在当前侧“源报文存在 + 成功结果”时动态追加最后一个「流水线」页签（不占位/不禁用），
  `pipeline` 模式用合成报文显式只读 raw 分支（不走渲染视图）并隐藏通用发送/
  攻击/会话工具；请求 ID 变化重置、同 ID 详情刷新不重置、结果/源响应消失回退 `raw`；
  正文右键菜单（`ContentPanel` 挂载的 `RequestContextMenu` viewer 精简模式）与历史行右键
  同属一套右键菜单体系；手动流水线条目按生效配置自适应：**恰好一张匹配侧启用手动图时
  直接执行**（`useManualPipelineMenu`，含互斥激活模式），否则「使用流水线处理…」打开
  全局弹窗。绑定重放：`RequestItem.manualPipeline`
  随编辑/会话替换/历史选择/重发/快照保留（`useRepeaterActions.handleUpdateRequest` 缺字段
  时从旧条目合并；显式 `manualPipeline: undefined` 为解除）；`replayMapper.createReplayRequestData`
  白名单透传并置于 `...config` 之后，非法绑定抛 `MANUAL_PIPELINE_BLOCKED:` 错误；
  `RepeaterContentPanel` 绑定条（更换/二次确认解除）与阻止提示（识别前缀、不伪造服务端
  响应/不 emit `replay-completed`）；绑定条目隐藏攻击入口，`ReplayHistoryList` 对绑定
  历史（含嵌套 `request`/`originalRequest` 绑定）隐藏 Mock/并发测试入口；共享
  `stores/repeaterInbox.ts` 供「发送到重放」与绑定路径共用，prepared 追加不拉详情；
  `web_debug` 白名单含 `pipeline_manual_run`。
- 画布 `GraphCanvas.vue`：@vue-flow/core（1.x）+ `@vue-flow/minimap`（导航器 `MiniMap`
  190×126，节点按类别色、可拖拽/缩放，开关跟随 `pipelineUi.prefs.showMinimap`）；
  **多端口节点**：`nodePorts.ts`（与后端 output_ports 对齐的端口规格）驱动
  `FlowNodeCard.vue` 渲染命名 source Handles（switch 规则#/否则、filter 通过/丢弃、
  httpIn 命中/未命中、httpRequest 2xx/非 2xx、exec 成功/非 0、trigger 首发/重复、
  timeRange 内/外、function #1..#8）；`Edge.fromPort` 经 `sourceHandle`（`p-N`）
  往返，边 id 不透明 `e-${index}`，删除/复制/右键菜单按 `(from,fromPort,to)` 三元组；
  **边界锚点**：hookIn/hookOut 由 `graphBoundary.ts` 自动维护（每图一个、类别色
  描边、hookIn 卡片副标题显示本图钩子·方向），不入节点面板/右键子菜单，删除/
  剪切/副本/连线由 `nodeCatalog.ts` 的 `isBoundaryKind`/`nodeHasSource`/
  `nodeHasTarget` 与 `pipelineCanvasOps.ts` 共同拦截；debug 为终点节点（无输出
  Handle），卡片尾部眼睛按钮经 `toggle-live` 事件直接切换 `params.listenLive`；
  **钩子地图**：画布左上角悬浮入口 `canvas-hook-entry`（当前钩子色点/名称 + 5 段位置条），
  点击打开 `PipelineHookMapDialog.vue`（步骤元数据在 `hookMap.ts`，文案在
  `pipelineHookMap.json`）——横向展示 `网络对端 → 发送前 → 发送后 → 接收后 → 显示前 →
  显示后 → 叮咚界面` 及改包回写环路，当前钩子以 SVG 蚂蚁线（`stroke-dashoffset` 流动虚线）
  + 呼吸光晕高亮，点击任一钩子可预览其触发时机/适用任务/数据语义并一键回到当前钩子；
  **连线流动效**：自定义边 `FlowEdge.vue`（`#edge-pipeline` 插槽，`edgeGeometry.ts`
  自写贝塞尔）叠加 dash 流动描边 + 彗星亮段——试算蓝/注入绿/实时琥珀/失败红，`stores/pipelineTrace.ts`
  播放状态机（试算/注入按 atMs 依次点亮、实时 350ms 限流整体脉冲、切图清空、
  新运行抢占）；**拖拽预览**：`useEdgeDragPreview.ts` 在节点拖动期间点亮其（含多选）
  全部关联入边/出边为天蓝色流动虚线，松手后 320ms 渐隐，真实数据脉冲优先于拖拽预览，
  重建画布时清空；`useReducedMotion.ts` 与 `@media (prefers-reduced-motion: reduce)`
  双保险（减少动效时仅静态高亮渐隐）；调试页签「流动轨迹」开关经
  `pipeline_set_trace` 打开实时事件；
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
- 帮助 `helpDocs.ts` + `helpDocs{Zh,En}{Nodes,Concepts,NodesFunction,NodesNew}.ts`：内置双语离线文档
  （37 种节点全覆盖 + 钩子/变量/定位/密钥/Go 协议/快捷键），搜索 + 分类目录 + 阅读区。
- 导入导出 `PipelineTransferDialog.vue` + `usePipelineTransfer.ts`（单图/整份配置，
  明文密钥警告）；历史 `stores/pipelineHistory.ts`（配置级快照，上限 50，防抖 400ms）。
- 其余：`NodeInspector.vue`（`nodeParamsRegistry.ts` 按 kind 动态渲染 35 个参数组件，
  共享 `NodePropertyField.vue`/`NodeWriteRefField.vue`/`NodeConditionEditor.vue`/
  `nodeParamsHelpers.ts`）、
  `ScriptManager.vue`（脚本库弹窗 + 编译测试）、`TestRunPanel.vue`（试算弹窗，
  种子报文不落库，完成后投递调试并切调试页签）、`stores/pipeline.ts`
  （分层草稿/脏标记/双作用域/撤销重做/帮助定位，对齐 environmentStore）。
