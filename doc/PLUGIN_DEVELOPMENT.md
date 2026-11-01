# 插件开发指南

叮咚支持用 Go 编写插件，介入代理流量、报文展示与历史分析。插件是**受信任的本地代码**（与「Go 脚本过滤」同策略）：它们以独立子进程运行，拥有当前用户的全部权限，**只安装可信来源的插件**。

## 1. 快速上手

最小插件目录：

```
my-plugin/
├── plugin.json
└── main.go
```

`plugin.json`：

```json
{
  "name": "my-first-plugin",
  "version": "0.1.0",
  "hooks": ["preSend"],
  "priority": 500
}
```

`main.go`：

```go
func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod {
    headers := map[string]string{}
    for k, v := range req.Headers {
        headers[k] = v
    }
    headers["x-my-plugin"] = "hello"
    return &RequestMod{Headers: headers}
}
```

然后在「插件」页点「添加插件」，选中 `plugin.json` 或目录内任意文件（或直接用单个内嵌清单的 `.go` 文件），勾选启用即可。编译缓存命中后启用是即时的。

## 2. plugin.json 参考

| 字段 | 必填 | 说明 |
|---|---|---|
| `name` | 是 | 全局唯一，≤128 字节，重名拒绝导入 |
| `version` | 是 | 版本号字符串，链上下文中传递给上下游插件 |
| `description` / `author` | 否 | 展示用 |
| `hooks` | 是 | 非空子集：`preSend` `postReceive` `decode` `encode` `annotate` `lifecycle` `passive` |
| `scopes` | 否 | `["proxy","replay"]` 子集，默认两者；作用于 preSend/postReceive |
| `priority` | 否 | 1–999999，默认 500；**0 保留给软件本身**，定义或设置 0 都会被拒绝 |
| `timeoutMs` | 否 | 单钩子超时 50–5000 毫秒，默认 200 |
| `entry` | 否 | Go 源码文件名，默认 `main.go` |
| `configSchema` | 否 | JSON Schema 子集，声明后「配置」页自动生成表单 |
| `ui.entry` | 否 | 插件页面入口 HTML（如 `ui/index.html`），可配 `ui/style.css`/`ui/script.js` |

单文件便捷形式：在 `.go` 文件首行写 `//dingdong:plugin {"name":"...","version":"...","hooks":["preSend"]}`，添加时自动生成规范目录（此形式不支持 ui）。

## 3. 优先级与链上下文（管道协作）

同一钩子的所有启用插件按 **(priority 升序, name 字母序)** 依次执行，后一个插件看到前一个插件的修改结果，像 Linux 管道一样逐级加工数据。管理页里可直接编辑级别来调整执行顺序。

每次钩子调用都会携带 `chain *ChainInfo`：

```go
type PluginRef struct {
    Name     string  // 插件名
    Version  string  // 版本号
    Priority uint32  // 级别
}
type ChainInfo struct {
    Self PluginRef
    Prev PluginRef  // 上一个插件；链首为内置插件 dingdong（级别 0）
    Next PluginRef  // 下一个插件；链尾为内置插件 dingdong（级别 1000000）
}
```

`Prev`/`Next` 永不为空：链的两端是软件本身的虚拟内置插件 `dingdong`（版本号 = 应用版本号）。插件可据此协作，例如「上游已解码则跳过自己」：

```go
if chain.Prev.Name == "aes-decoder" {
    return nil // 上游已处理
}
```

## 4. Go API 参考

所有钩子函数都是可选声明驱动：manifest 声明了什么钩子，源码就必须实现对应函数（缺函数 = 编译错误，错误显示在插件「详情/输出」页）。

```go
// preSend：请求发往目标前（代理透传 scope="proxy"，重放 scope="replay"）
func onRequest(req *Request, scope string, chain *ChainInfo) *RequestMod

// postReceive：收到响应后
func onResponse(req *Request, resp *Response, scope string, chain *ChainInfo) *ResponseMod

// decode：报文详情/拦截视图展示前，密文 → 明文（至少实现一个）
func decodeRequest(req *Request, chain *ChainInfo) *RequestMod
func decodeResponse(req *Request, resp *Response, chain *ChainInfo) *ResponseMod

// encode：编辑后的明文 → 密文（重放/拦截 Forward 前）
func encodeRequest(req *Request, chain *ChainInfo) *RequestMod

// annotate：写库后异步打标（高亮/备注），返回 nil 或空 Annotation 表示不打标
func annotateRequest(req *Request, chain *ChainInfo) *Annotation
func annotateResponse(req *Request, resp *Response, chain *ChainInfo) *Annotation

// passive：历史流量批量分析（spawn-per-batch）
func analyze(item *HistoryItem) *Finding

// lifecycle：启用/停用时回调
func onLoad(cfg json.RawMessage) error   // 配置在启动时传入
func onUnload()

// 插件页面/配置（声明 ui 时 onAction 必须实现）
func onAction(action string, payload json.RawMessage) any
func onConfigChanged(cfg json.RawMessage)  // 可选：配置被前端修改时推送

// 日志：输出到插件「输出」页
logf("format %v", value)
logErrorf("format %v", value)
```

关键类型（字段即 JSON 名）：`Request{Method, URL, Headers, Body []byte, ContentType}`、`Response{StatusCode, Headers, Body, ContentType}`、`RequestMod/ResponseMod`（指针字段，nil = 不修改）、`Annotation{Color, Note}`、`Finding{Severity, Title, Detail}`、`HistoryItem`（与 Go 脚本过滤同构，含 `InScope`）。

`RequestMod.Body` 是 `*[]byte`：nil = 不动正文；指向空切片 = 清空正文。

## 5. 加解密场景（decode/encode 成对）

典型诉求：目标应用对 body 做了应用层加密，希望在详情/拦截/重放器里看到明文、编辑明文、发出去仍是密文。

- 库里永远存**原始密文**；`decode` 只在读取详情时执行，结果不落库
- 详情页/重放器显示明文并带「已解码」徽标；Hex 编辑器默认基于解码后字节
- 重放时前端带 `bodyDecoded` 标记，后端先跑 `encode` 链再跑 `preSend`（scope=replay）链；**encode 失败会中止重放**（不会把明文发出去）
- 拦截视图同样：入队前 decode 展示明文，编辑后 Forward 先 encode；encode 失败则请求留在队列
- **双重加密陷阱**：代理透传流量本身已是客户端加密的密文，所以加密只应发生在 `encode`（重放/拦截编辑回写）里；如果你的 `onRequest` 也要加密，务必只在 `scope == "replay"` 时执行，manifest 里用 `"scopes": ["replay"]` 限定

```go
// 示意：把 myDecrypt/myEncrypt 替换为你的实际算法（如 AES-GCM + 密钥来自 onLoad 配置）
func decodeRequest(req *Request, chain *ChainInfo) *RequestMod {
    plain, err := myDecrypt(req.Body)
    if err != nil { return nil }
    return &RequestMod{Body: &plain}
}

func encodeRequest(req *Request, chain *ChainInfo) *RequestMod {
    cipher, err := myEncrypt(req.Body)
    if err != nil { panic(err) } // panic 会作为错误返回，重放中止
    return &RequestMod{Body: &cipher}
}
```

## 6. 插件前端接口

### 6.1 configSchema 自动配置表单

```json
"configSchema": {
  "properties": {
    "apiKey": { "type": "string", "label": "API Key" },
    "level": { "type": "enum", "options": ["low", "high"], "label": "级别" },
    "debug": { "type": "boolean", "label": "调试" }
  }
}
```

字段类型：`string` / `number` / `boolean` / `enum`（需 `options`）/ `textarea`。配置保存在数据目录 `config/plugins/<id>/config.json`，保存时运行中的插件会收到 `onConfigChanged` 推送。

### 6.2 自定义插件页面（ui.entry）

`ui/index.html` + 可选 `ui/style.css` / `ui/script.js`，渲染在沙箱 iframe（`sandbox="allow-scripts"`，无法访问主应用 DOM/localStorage）中。页面里注入全局 `window.dingdong`：

```js
window.addEventListener('dingdong-ready', () => {
  dingdong.getConfig().then(cfg => { /* 读取配置 */ })
  dingdong.setConfig({ apiKey: '...' })           // 保存配置（触发 onConfigChanged）
  dingdong.call('myAction', { any: 'payload' })   // 调 Go 侧 onAction，返回 Promise
  dingdong.log('hello')                           // 写插件输出页
})
```

桥接是 postMessage + 随机 token 握手 + 方法白名单（getConfig/setConfig/call/log），插件页面不能发起其他 IPC。

## 7. 限额与容错

- 源码 ≤128 KiB；插件总数 ≤64；UI 单文件 ≤256 KiB；配置 ≤64 KiB
- 编译 60s（并发 1，`GOPROXY=off`/`GOTOOLCHAIN=local`，目标 go 1.20，无第三方依赖）
- 实时钩子单插件默认 200ms 超时，整条链总预算 1s，**超时/崩溃/协议错误一律 fail-open**（跳过该插件，流量正常转发）
- 同一插件连续失败 5 次熔断（状态变「错误」），30s 冷却后试探重启；崩溃按 1s→30s 退避重启
- passive 分批 100 条 / 32 MiB，单批 15s，并发 1
- 日志缓冲每插件 500 条（输出/错误面板可清空）
- 编译缓存按 源码+协议版本+Go 版本+OS/ARCH 哈希，源码改动后点「重载」强制重编译

## 8. 调试

- 「输出」页看 `logf` 日志与运行时事件；「错误」页只看错误流（含插件进程 stderr）
- 「详情」页底部可查看已导入的 manifest 与源码
- 编译错误在启用时写入状态徽标与「详情」页的错误框
- 开发期可用 `DINGDONG_WEB_DEBUG=1 make dev`，经 127.0.0.1:1421 调试桥直接调用全部插件命令

## 9. 协议附录（调试用，普通用户无需关心）

宿主与插件进程间是 stdin/stdout 的 JSON Lines：

- `{"type":"hello","protocol":"dingdong-go-plugin-v1"}` → 插件回 `{"type":"ready","protocol":...,"hooks":[...]}`
- `{"type":"invoke","id":N,"hook":"preSend","chain":{...},"request":{...},"scope":"proxy"}` → `{"type":"result","id":N,"requestMod":{...},"error":"..."}`
- 插件随时可写 `{"type":"log","level":"info|error","message":"..."}`
- body 一律 Base64；`--passive` 命令行参数进入批处理模式（逐行 HistoryItem 进，逐行 `{"id","finding"|"error"}` 出）
