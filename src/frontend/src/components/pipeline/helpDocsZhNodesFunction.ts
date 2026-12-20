import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_ZH_NODES_FUNCTION: HelpDoc[] = [
  {
    id: 'node-function',
    category: 'node',
    title: '函数节点（function）',
    summary: 'Go 内联函数：自定义报文处理逻辑，支持最多 8 个输出端口路由。',
    body: `## 用途
用 Go 编写 \`handle\` 函数处理报文，适合现成节点覆盖不了的自定义逻辑。复用叮咚内置 Go 工具链与编译缓存，代码内联在节点参数中。

## 契约
- 函数签名：\`func handle(msg *FnMessage) ([]FnOutput, error)\`
- \`FnMessage\`：Payload() / PayloadText / Topic / Headers / Vars / Method / URL / StatusCode / Direction / PartIndex / PartCount
- \`FnOutput\`：Port（0..7 决定输出端口）、Drop（丢弃不激活下游）、SetPayload(body)、Headers、SetVars

## 路由规则
- 单输出：改动直接写回报文，按 Port 发主报文
- 多输出：按端口分桶为序列帧（下游可接 sort/batch/join）
- 全部 Drop 或空返回：不激活任何下游

## 限制
代码 ≤64 KiB；超时 1..30 秒可调；单次执行产出 ≤64 帧。`
  },
  {
    id: 'node-switch',
    category: 'node',
    title: '分支节点（switch）',
    summary: '按条件规则把报文路由到不同端口，支持首命中停止与否则分支。',
    body: `## 用途
对属性值逐条评估规则，命中的端口发出报文，类似编程语言的 switch/if-else。

## 参数
- 属性：被评估的取值（Body / JSON 字段 / 表单 / 请求头 / 查询参数 / 变量 / 内置）
- 规则列表：eq / neq / lt / lte / gt / gte / contains / notContains / regex / startsWith / endsWith / empty / notEmpty / between / always；value、value2 支持 {{变量}}
- 首命中停止：命中第一条规则后不再评估后续
- 否则：无规则命中时走最后一个「otherwise」端口

## 端口
每条规则一个端口（#1、#2…），勾选否则后追加 otherwise 端口；数值可解析时数值比较，否则字典序。`
  },
  {
    id: 'node-change',
    category: 'node',
    title: '改写节点（change）',
    summary: 'set / delete / move 报文位置与变量，支持类型化 JSON 写入。',
    body: `## 用途
对报文位置（body、JSON 字段、表单、请求头、查询参数）或上下文变量做批量改写，最多 10 条规则按序执行。

## 操作
- set：把模板展开后的值写入目标；valueType=json 时先解析再按类型写入（JSON 字段写数字/布尔/对象）
- delete：删除变量或报文位置（请求头 / JSON 字段 / 表单 / 查询参数）
- move：把来源值写入目标并删除来源；来源缺失时报错（整图 fail-open）

## 提示
请求头写入遵守传输头保护（Host / Content-Length / Transfer-Encoding 不可改）。`
  },
  {
    id: 'node-range',
    category: 'node',
    title: '范围映射节点（range）',
    summary: '数值区间映射：scaleClamp / clamp / wrap 三种模式。',
    body: `## 用途
把输入数值从一个区间映射到另一个区间，常用于比例缩放、限幅与环形计数。

## 参数
- 属性：输入取值；非数字时原样通过（不报错）
- minIn / maxIn / minOut / maxOut：支持 {{变量}}；minIn 不能等于 maxIn
- 模式：scaleClamp（缩放并限幅）、clamp（先限幅输入再缩放）、wrap（缩放后对输出区间取模）
- 输出：写入变量或报文位置；asNumber 时 JSON 字段写数字类型

## 示例
温度 0..10 → 0..100：输入 5 得 50，输入 15 在 scaleClamp 下得 100，wrap 下得 50。`
  },
  {
    id: 'node-textTemplate',
    category: 'node',
    title: '文本模板节点（textTemplate）',
    summary: '用 {{变量}} 与内置变量渲染文本，写入报文或变量。',
    body: `## 用途
渲染一段模板文本并写入输出（body、JSON 字段、表单、请求头、查询参数或变量）。

## 可引用变量
- 上下文变量与序列帧变量（seq.index / seq.count / seq.key）
- 内置变量：body、method、url、statusCode、direction、contentType

## 限制
模板 ≤64 KiB，渲染结果 ≤4 MiB；未定义变量保持字面原样。`
  },
  {
    id: 'node-delay',
    category: 'node',
    title: '延迟节点（delay）',
    summary: '按毫秒延迟透传报文；序列模式逐帧延迟并受总预算约束。',
    body: `## 用途
让报文在节点处等待指定毫秒后继续，常用于限速或时序编排。

## 参数
- ms：0..5000 毫秒；真实阻塞当前异步任务

## 序列行为
序列输入时逐帧延迟；单帧毫秒 × 帧数不得超过 10 秒总预算，否则节点失败（整图 fail-open）。`
  },
  {
    id: 'node-trigger',
    category: 'node',
    title: '触发节点（trigger）',
    summary: '首发端口发原帧，重复端口按份数发出副本序列（注入 seq.index/count）。',
    body: `## 用途
一次触发产生多条消息：端口 0（首发）输出原报文，端口 1（重复）输出 count 份副本序列帧。

## 参数
- count：1..100 份
- initialDelayMs / intervalMs：首次延迟与每份间隔，满足 initialDelay + (count-1)×interval ≤ 5000 毫秒

## 副本帧
每份副本克隆当前报文，并注入 seq.index（0 起）与 seq.count 变量，供下游拆分/函数节点使用。`
  },
  {
    id: 'node-exec',
    category: 'node',
    title: '执行命令节点（exec）',
    summary: '直接执行外部命令（不经 shell），按退出码路由成功/非 0 端口。',
    body: `## 用途
执行本机命令并回收输出：退出码 0 走端口 0，非 0 走端口 1。

## 参数
- program / args（每行一个参数，支持 {{变量}}）：不经 shell，无注入面
- stdin=body 时把报文正文写入子进程标准输入
- stdoutTo：none / var（存 saveAs 变量，默认 stdout）/ body（替换报文正文）
- saveExitCodeAs / saveStderrAs：退出码与 stderr 存变量
- timeoutMs：1..30 秒，超时强杀并报错

## 注意
这是受信任的本机能力（非沙箱）：命令随图导出，分享前请审查；副作用不可回滚，建议放在图的末尾。`
  },
  {
    id: 'node-filter',
    category: 'node',
    title: '过滤节点（filter）',
    summary: '条件过滤（通过/丢弃两端口）或按键去重保留首次出现。',
    body: `## 用途
- condition 模式：对属性求一条条件规则，通过走端口 0，丢弃走端口 1
- dedupe 模式：按 key（属性，空 = 报文正文）去重，首次出现走端口 0，重复走端口 1

## 说明
去重状态仅存在于本次节点执行（最多 64 个键），不跨运行保留；条件规则与分支节点共用同一比较语义。`
  },
  {
    id: 'node-timeRange',
    category: 'node',
    title: '时间窗口节点（timeRange）',
    summary: '按本地时间窗口路由：窗口内 / 窗口外两端口，支持跨午夜。',
    body: `## 用途
按当前本地时间把报文路由到「窗口内」（端口 0）或「窗口外」（端口 1）。

## 参数
- windows（≤8 条）：days 为星期 1..7 的逗号列表（空 = 每天），start/end 为 HH:MM
- end ≤ start 视为跨午夜窗口（如 22:00-06:00）

## 提示
判定在节点执行瞬间取一次本地时间；起止时间非法时节点失败（整图 fail-open）。`
  }
]
