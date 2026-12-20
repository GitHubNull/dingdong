import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_ZH_NODES: HelpDoc[] = [
  {
    id: 'node-inject',
    category: 'node',
    title: '注入节点（inject）',
    summary: '手动触发的报文种子：点击节点上的 ▶ 只执行该节点及下游子图，结果投递到「调试」。',
    body: `## 用途
注入节点是调试流水线的起点。正常代理链路不会执行它；点击节点右侧的 ▶ 时，它会按参数字段构造一条种子报文，并只运行该节点及其下游子图（沿连线可达的节点），结果写入右侧「调试」页签。

## 参数
- 方向：自动（跟随所属图的方向）/ 请求 / 响应
- 方法、URL、状态码（状态码仅在响应报文里生效）
- 请求头：每行一个 \`Name: Value\`，\`#\` 开头为注释行
- Body：纯文本，按 UTF-8 写入报文体
- 变量：每行 \`name=value\`，值支持 {{已有变量}} 展开，供下游节点引用

## 示例
方向=请求、方法=POST、URL=http://example.test/api/login、Body=admin，变量 token=abc；下游用 {{token}} 即可取到 abc。

## 提示
注入节点没有输入端口，只有输出端口；它不参与整图拓扑执行，因此不会影响其它节点的执行顺序。`
  },
  {
    id: 'node-extract',
    category: 'node',
    title: '提取节点（extract）',
    summary: '从请求头、JSON、表单、查询参数或 Body 中提取值，存入上下文变量供下游引用。',
    body: `## 用途
从报文中抽取一段文本写入上下文变量，只改变量、不改报文。

## 参数
- 来源：Body 全文 / 请求头 / JSON 字段 / 表单字段 / URL 查询参数
- 选择器：请求头写头名（如 Authorization）；JSON 写路径（如 data.secret 或 list[0].token）；表单与查询参数写字段名（值会做 URL 解码）
- 存入变量：必填，下游通过 {{变量名}} 引用
- 正则提取（可选）：对提取结果再匹配；有捕获组取第 1 组，否则取整个匹配

## 失败情形
来源不存在、路径未命中、正则无效或未命中时该节点失败，整个图的改动会被原子放弃（fail-open，不影响线上报文）。`
  },
  {
    id: 'node-template',
    category: 'node',
    title: '模板变量节点（template）',
    summary: '用 {{变量}} 拼装字符串并存入新的上下文变量。',
    body: `## 用途
把多个已有变量或前后缀拼成一个新变量，只改变量、不改报文。

## 参数
- 存入变量：必填
- 模板：例如 \`Bearer {{token}}\`；{{name}} 会被替换为上下文变量值，未定义的变量保持字面原样

## 示例
已有变量 token=abc，模板 \`prefix-{{token}}\` 产出 prefix-abc，存入变量 headerValue。`
  },
  {
    id: 'node-decode',
    category: 'node',
    title: '解码节点（decode）',
    summary: '对整体 Body 或指定字段做解码：Base64、Hex、URL、HTML、Unicode、gzip/zlib/deflate/brotli/zstd。',
    body: `## 支持的算法
- 文本编码：base64、base64url、hex、url、html、unicode
- 压缩格式：gzip、zlib、deflate、brotli、zstd

## 作用目标
- 整体 Body：输入输出都按原始字节处理
- JSON 字段 / 表单字段 / 请求头 / URL 查询参数：按文本读写，结果必须是合法 UTF-8

## 选择器
JSON 字段写路径（如 data.payload 或 list[0].cipher）；表单与查询参数写字段名；请求头写头名。`
  },
  {
    id: 'node-encode',
    category: 'node',
    title: '编码节点（encode）',
    summary: '解码节点的逆操作：把报文按指定算法编码或压缩。',
    body: `## 支持的算法
- 文本编码：base64、base64url、hex、url、html、unicode
- 压缩格式：gzip、zlib、deflate、brotli、zstd

## 作用目标
与解码节点一致：整体 Body 按字节处理；字段级定位按文本读写（结果须为 UTF-8）。

## 常见组合
- 「显示前」图：先解码节点再解密节点，把线上密文转成明文展示
- 「发送前」图：先加密节点再编码节点，把明文改包重新变为线上格式`
  },
  {
    id: 'node-decrypt',
    category: 'node',
    title: '解密节点（decrypt）',
    summary: '内置 AES、SM4、RSA、SM2 解密，支持 {{变量}} 引用密钥与 IV。',
    body: `## 支持的算法
- 对称：aes-128-cbc、aes-192-cbc、aes-256-cbc、aes-128-gcm、aes-256-gcm、sm4-ecb、sm4-cbc
- 非对称：rsa（PKCS#1 v1.5）、rsa-oaep-sha1、rsa-oaep-sha256、sm2

## 通用参数
- 密钥与密钥编码（UTF-8 / Hex / Base64）；支持 {{变量}} 引用
- IV/Nonce 与 IV 编码：CBC 需 16 字节，GCM 需 12 字节，ECB 不需要
- SM2 密文顺序：C1C3C2（默认，主流）或 C1C2C3
- 输入编码 / 输出编码：默认 base64 输入、raw（UTF-8 文本）输出；整体 Body 配 raw 时按原始字节处理；字段级定位只能写文本
- 作用目标：整体 Body、JSON 字段、表单字段、请求头、URL 查询参数

## 密钥格式
- 对称算法：原始密钥字节，按所选编码解析（AES-128/192/256 对应 16/24/32 字节；SM4 为 16 字节）
- RSA：PEM（PKCS#1/PKCS#8）或 base64/hex 编码的 DER
- SM2：Hex/Base64 原始字节（公钥 65 字节含 04 前缀，私钥 32 字节）`
  },
  {
    id: 'node-encrypt',
    category: 'node',
    title: '加密节点（encrypt）',
    summary: '解密节点的逆操作：按 AES、SM4、RSA、SM2 加密并写回报文或字段。',
    body: `## 支持的算法
与解密节点相同：aes-128/192/256-cbc、aes-128/256-gcm、sm4-ecb、sm4-cbc、rsa、rsa-oaep-sha1、rsa-oaep-sha256、sm2。

## 编码约定
- 默认 raw（UTF-8 文本）输入、base64 输出；整体 Body 配 raw 输出时直接写原始字节
- 输入/输出编码可选 auto（按 raw 处理）、raw、hex、base64
- 其它参数（密钥、IV、密文顺序、作用目标）与解密节点一致

## 典型用法
在「发送前」图里还原改包：先用解密节点在「显示前」生成明文展示副本，改包后「发送前」图用加密节点重新加密回线上格式。`
  },
  {
    id: 'node-hash',
    category: 'node',
    title: '摘要节点（hash）',
    summary: '计算 MD5、SHA1、SHA256、SM3 摘要，写入变量或写回字段。',
    body: `## 参数
- 摘要算法：md5、sha1、sha256、sm3
- 输出编码：hex 或 base64
- 存入变量（可选）：填写后只写变量、不改报文
- 作用目标：未填存入变量时把摘要写回所选位置（整体 Body、JSON 字段、表单字段、请求头、URL 查询参数）

## 示例
对整体 Body 计算 sha256 并存入变量 sign，再用模板变量节点拼进 Authorization 头。`
  },
  {
    id: 'node-goScript',
    category: 'node',
    title: 'Go 脚本节点（goScript）',
    summary: '用 Go 标准库编写自定义变换，入口为 transform(in *NodeInput) (*NodeOutput, error)。',
    body: `## 参数
- 脚本：在工具栏「脚本库」中维护的自定义脚本
- 超时（毫秒）：可选，默认 10 秒

## 运行协议
脚本入口为 \`func transform(in *NodeInput) (*NodeOutput, error)\`：
- in 提供 hook、direction、method、url、statusCode、headers、bodyBase64、vars、params；用 in.Body() 取得报文字节
- out 可设置 bodyBase64（用 out.SetBody(bytes)）、headers、setVars、log、error
- 未设置 bodyBase64 表示不改动 Body；setVars 写入的变量可供下游 {{name}} 引用

## 限制
- 仅标准库，GOPROXY=off 离线编译，脚本上限 128 KiB
- 需要本机存在 Go 1.20+ 工具链；未检测到工具链时节点不可用
- 脚本在独立子进程执行，受超时限制，panic 会被捕获并回报为节点错误`
  },
  {
    id: 'node-debug',
    category: 'node',
    title: '调试节点（debug）',
    summary: '穿透探针：原样放行报文，并在试算/触发或实时流量（listenLive）中把当前报文输出到调试面板。',
    body: `## 用途
调试节点不修改报文，只作为观察点。它是终点节点：没有输出端口，不能再连线到后续节点。试算或注入触发时，每个执行到的节点都会留步进输出；调试节点的特殊之处是可以在真实流量中通过实时监听（listenLive）被唤醒。

## 参数
- 输出内容：body / headers / vars / all，决定实时调试时重点展示的内容（完整报文始终可在调试面板展开查看）
- 标签：实时调试输出使用的显示名称，留空则用节点名
- 实时监听（listenLive）：默认关闭；开启后，真实代理流量经过该节点时经 pipeline:debug 事件实时推送到「调试」页签

## 编号与尾部开关
- 新拖入的调试节点自动命名为「调试 #1」「调试 #2」…（图内自增，删除不重排），调试面板条目按此名字对号入座
- 节点卡片尾部的眼睛按钮可直接开关实时监听，与右侧配置的 listenLive 双向同步

## 注意
实时监听仅对已保存并启用、且挂在真实触发钩子（发送前 / 接收后 / 显示前）上的图生效。`
  },
  {
    id: 'node-hookIn',
    category: 'node',
    title: '接收钩子节点（hookIn）',
    summary: '图的入口锚点：钩子报文从这里进入本图，只出不进；每图一个、自动维护、不可删除。',
    body: `## 用途
接收钩子是整张图的起点。钩子触发时，报文从它出发沿连线流入下游节点；卡片副标题显示本图挂载的钩子与方向（如「发送前 · 请求」），一眼看清报文从哪进图。

## 语义
- 图中存在接收钩子节点时，它是唯一入口：未与它连通的孤立节点不再被自动执行（没有它的旧图保持「所有起点自动接收报文」的隐式语义）
- 它只出不进，不能作为连线目标；每图至多一个，由系统自动补齐，不可删除
- 打开旧图时自动补齐，并把原来的起点节点接到它后面（语义等价的迁移）`
  },
  {
    id: 'node-hookOut',
    category: 'node',
    title: '返回钩子节点（hookOut）',
    summary: '图的出口锚点：到达这里的报文即本图交回钩子的结果，只进不出；每图一个、自动维护、不可删除。',
    body: `## 用途
返回钩子是整张图的终点。把你期望生效的链路终点连到它，就能在画布上确认「改完的报文从这里回到钩子（代理/重放）」；连线轨迹动画也在它这里收尾。

## 语义
- Main 平面下所有节点共享同一份报文：图执行完后的最终状态即交回钩子的结果，任一节点失败则整图回滚原样放行
- 它是终点节点，没有输出端口；每图至多一个，由系统自动补齐，不可删除
- 到达它的残余序列（未 join 的帧流）会被静默丢弃，不会导致整图失败`
  },
  {
    id: 'node-comment',
    category: 'node',
    title: '注释节点（comment）',
    summary: '画布上的便签，用于记录说明与分享；不执行、不参与拓扑排序，也不能连线。',
    body: `## 用途
在画布上放置一张便签，向其他使用者解释流程思路、参数来源或注意事项。注释节点没有输入/输出端口，禁止与任何节点连线，执行时自动跳过。

## 参数
- 文本：便签正文，支持 Markdown 风格书写与 {{变量}} 字面说明

## 与节点备注的区别
每个功能节点在「配置」页签也有「节点备注」字段：鼠标悬浮节点上的气泡图标即可查看；注释节点则用于更长的整图说明。两者都会随图导出。`
  }
]
