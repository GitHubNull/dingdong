import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_ZH_NODES_NETWORK: HelpDoc[] = [
  {
    id: 'node-httpIn',
    category: 'node',
    title: 'HTTP 入口节点（httpIn）',
    summary: '入口匹配门卫：按方向/方法/URL/状态码判定，命中与未命中两端口。',
    body: `## 用途
作为图入口的「门卫」：满足条件的报文走端口 0（命中），否则走端口 1（未命中）。它只做判定，不监听端口、不替代代理。

## 参数
- 方向：请求 / 响应 / 不限
- 方法：逗号分隔（如 GET,POST），空 = 不限
- urlMatch：any / contains / prefix / regex + urlPattern
- statusMatch（仅响应）：精确状态码（200）、2xx 或区间（200-299）

## 提示
与钩子的关系：图仍由所属钩子触发，httpIn 负责在图内做入口分流；未命中分支可接调试或直接终止。`
  },
  {
    id: 'node-httpResponse',
    category: 'node',
    title: 'HTTP 响应节点（httpResponse）',
    summary: '改写响应报文的状态码 / 头 / 正文；请求帧原样透传。',
    body: `## 用途
对响应帧改写状态码（100..599）、响应头（每行 \`Name: Value\`，支持 {{变量}}）与正文（bodyMode=replace 时按模板渲染）。

## 边界
请求帧原样透传不改。本节点没有「短路伪造响应」能力——流水线挂在发送前/接收后/显示前钩子，无法在代理层拦截并直接回包；要伪造响应请用 Mock 模块。

## 失败情形
状态码越界或头格式非法时节点失败，整图改动放弃（fail-open）。`
  },
  {
    id: 'node-httpRequest',
    category: 'node',
    title: 'HTTP 请求节点（httpRequest）',
    summary: '发起出站 HTTP 请求：2xx / 非 2xx 两端口，可回收响应到变量或正文。',
    body: `## 用途
调用外部 HTTP 服务（回调、联动、拉取配置）：2xx 走端口 0，其余（含重定向与网络错误前的响应）走端口 1。

## 参数
- method / url（支持 {{变量}}；url 为空 = 当前帧 URL，仅 http/https）
- headers：每行 \`Name: Value\`
- bodySource：none / template / message（当前帧正文）
- saveAs：响应正文（或经 extractPointer 提取的 JSON 字段）存变量
- statusSaveAs：状态码存变量；writeBack=body：响应正文替换报文
- timeoutMs 1..30 秒；maxResponseBytes ≤4 MiB；不跟随重定向、不走系统代理

## 注意
网络副作用不可回滚，建议放在图末尾；试算无副作用图更安全。`
  }
]

export const HELP_DOCS_ZH_NODES_SEQUENCE: HelpDoc[] = [
  {
    id: 'node-split',
    category: 'node',
    title: '拆分节点（split）',
    summary: '把报文拆成序列帧：JSON 数组 / NDJSON / 行 / 分隔符 / 定长块。',
    body: `## 用途
把一条报文拆成多条序列帧供下游逐帧处理（function、sort、batch 等）。

## 模式
- array：顶层 JSON 数组逐元素拆分
- ndjson：每行一个 JSON 值
- lines：按行拆分（兼容 CRLF）
- delimiter：按自定义分隔符
- chunks：按 chunkSize 字节定长切块

## 帧变量
每帧注入 seq.index / seq.count；maxItems（默认 200，上限 1000）超限时报错。`
  },
  {
    id: 'node-join',
    category: 'node',
    title: '合并节点（join）',
    summary: '把序列帧折叠回主报文：array / text / keyedObject 三种归并。',
    body: `## 用途
split 的逆操作：把序列帧归并为一条报文写回主平面（changed=true）。

## 模式
- array：各帧正文（JSON 值）合成 JSON 数组
- text：按 separator 拼接各帧正文
- keyedObject：按 keyProperty 的取值作为键，帧正文（JSON 值）作为值合成对象；键重复时后者覆盖

## 变量
各帧变量按顺序并入上下文（后者覆盖）。仅收到主报文时原样透传。`
  },
  {
    id: 'node-sort',
    category: 'node',
    title: '排序节点（sort）',
    summary: '按 key 对序列帧稳定排序：string / number / auto，升序或降序。',
    body: `## 用途
对序列帧按 keyProperty 排序，Main 输入原样透传。

## 参数
- keyProperty：排序键（属性取值，缺失排最后）
- as：string / number / auto（双数值可解析时数值比较，否则字典序）
- order：asc / desc；排序稳定（等值保持原顺序）`
  },
  {
    id: 'node-batch',
    category: 'node',
    title: '批处理节点（batch）',
    summary: '按组大小分批为数组帧，或整体折叠回主报文。',
    body: `## 用途
- group：每 size（1..1000）帧合成一帧，正文为 JSON 数组，变量取组内并集
- collapseToArray：全部帧折叠为一个 JSON 数组写回主报文正文，变量并集并入上下文（changed=true）

## 提示
collapseToArray 是 join(array) 的便捷写法；要保留分组请用 group + join。`
  }
]

export const HELP_DOCS_ZH_NODES_PARSE: HelpDoc[] = [
  {
    id: 'node-json',
    category: 'node',
    title: 'JSON 节点（json）',
    summary: 'pretty / minify / extract / validate；many 把顶层数组展开为序列。',
    body: `## 用途
- pretty：格式化（2 空格缩进）
- minify：压缩为单行
- extract：按路径取值（如 data.secret、list[0].token）写输出
- validate：仅校验合法性，不合法则节点失败

## many
勾选后顶层数组逐元素展开为序列帧（注入 seq.index/count），供下游逐帧处理。`
  },
  {
    id: 'node-xml',
    category: 'node',
    title: 'XML 节点（xml）',
    summary: 'XML ↔ JSON 双向转换与校验，遵循固定映射约定。',
    body: `## 约定
- 属性 → \`@name\` 键
- 重复子元素 → 数组
- 混合文本 → \`#text\` 键
- 单根元素；深度 ≤64；不解析外部实体

## 动作
- toJson：XML → JSON
- fromJson：JSON → XML（顶层恰好一个键作为根元素名）
- validate：仅校验良构`
  },
  {
    id: 'node-yaml',
    category: 'node',
    title: 'YAML 节点（yaml）',
    summary: 'YAML ↔ JSON 双向转换与校验；many 多文档展开为序列。',
    body: `## 动作
- toJson：YAML → JSON（紧凑）
- fromYaml：JSON → YAML
- validate：仅校验合法性

## many
勾选后按 \`---\` 多文档拆分，每个文档一帧（JSON 形式），注入 seq.index/count。`
  },
  {
    id: 'node-csv',
    category: 'node',
    title: 'CSV 节点（csv）',
    summary: 'CSV ↔ JSON：parse 转数组，stringify 回写 CSV，many 逐行成帧。',
    body: `## 动作
- parse：CSV → JSON；hasHeader 时行为对象（表头为键），否则为数组；delimiter 支持 , ; 制表符；trim 去首尾空白
- stringify：JSON 数组 → CSV；hasHeader 时表头取全部键的字典序
- many：parse 时逐行展开为序列帧（≤1000 行；总上限 10000 行）

## 提示
字段含分隔符/引号/换行时按 RFC 4180 转义。`
  },
  {
    id: 'node-html',
    category: 'node',
    title: 'HTML 节点（html）',
    summary: 'CSS 选择器提取 text / html / attr；all 全匹配展开为序列。',
    body: `## 用途
从 HTML 正文按 CSS 选择器提取内容；不执行脚本、不加载外部资源。

## 参数
- selector：CSS 选择器（如 li.item、a#link）
- extract：text（内文本）/ html（内部 HTML）/ attr（配合 attr 参数取属性值）
- all：全部匹配展开为序列帧（≤1000）；否则仅首个匹配
- trim：去除结果首尾空白

## 失败情形
选择器无效或未命中时节点失败（整图 fail-open）。`
  }
]

export const HELP_DOCS_ZH_NODES_STORAGE: HelpDoc[] = [
  {
    id: 'node-fileWrite',
    category: 'node',
    title: '写入文件节点（fileWrite）',
    summary: '把报文/变量/模板内容写入本机文件：原子替换或追加。',
    body: `## 用途
把内容写入绝对路径文件：非追加时先写临时文件再原子改名，追加时直接 append；createParent 可自动建目录。

## 参数
- path：绝对路径（支持 {{变量}}，拒绝相对路径与 ..）
- contentSource：body / var（varName）/ template
- encoding：text / base64（把内容先 base64 再写）

## 注意
≤64 MiB；受信任本机能力（非沙箱），副作用不可回滚，建议放在图末尾。`
  },
  {
    id: 'node-fileRead',
    category: 'node',
    title: '读取文件节点（fileRead）',
    summary: '读取本机文件到变量或报文：text / base64，≤4 MiB。',
    body: `## 用途
读取绝对路径文件写入输出（默认变量 fileContent）：text 要求 UTF-8，base64 输出编码文本。

## 失败情形
文件不存在、超过 4 MiB、非 UTF-8（text 模式）或路径非法（相对路径、含 ..）时节点失败（整图 fail-open）。`
  }
]
