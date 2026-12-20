import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_ZH_CONCEPTS: HelpDoc[] = [
  {
    id: 'concept-hooks',
    category: 'concept',
    title: '钩子与执行时机',
    summary: '五条钩子组成报文生命周期：发送前、发送后、接收后、显示前、显示后。',
    body: `## 五条钩子
- 发送前（preSend）：报文发出前最后改写，用于把改包内容重加密回线上格式
- 发送后（postSend）：预留位，暂无自动触发点
- 接收后（postReceive）：收到对端报文后进入展示链，先于显示前执行
- 显示前（preDisplay）：生成拦截队列/历史/详情展示副本，例如密文转明文
- 显示后（postDisplay）：预留位，暂无自动触发点

## 方向
每张图可限定 请求 / 响应 / 双向，只有报文方向匹配时才会执行。

## 生效规则
- 流水线总开关启用、图启用、且钩子有触发点时，真实流量才自动执行
- 留位钩子（发送后 / 显示后）可以编排并用「试算」验证，但不会自动触发
- 每张图原子生效：图内任一节点失败，该图的改动整体放弃且不影响其它图，线上报文按原样放行（fail-open）`
  },
  {
    id: 'concept-two-track',
    category: 'concept',
    title: '双轨语义（密文直通 / 展示解密 / 改包重加密）',
    summary: '线上真实报文始终是密文；展示副本解密仅供查看；改包后发送前重加密。',
    body: `## 三条轨道
- 线上直通：没有改包时，代理转发的始终是原始密文，流水线不会改动线上内容
- 展示副本：显示前钩子生成的解密明文只进入拦截队列、历史和详情展示，不影响线上流量
- 改包重加密：发送前钩子针对被修改的报文执行，重新加密/编码成线上格式再发出

## 推荐编排
- 显示前图：解码 → 解密（密文转明文）
- 发送前图：加密 → 编码（明文改包转回线上格式）
- 配合 {{name}} 变量与模板节点在节点间传递密钥、IV、签名

## 注意
解密失败时整图原子放弃（fail-open），展示副本保持密文，不会导致请求失败。`
  },
  {
    id: 'concept-variables',
    category: 'concept',
    title: '变量与模板引用',
    summary: '上下文变量按图隔离，节点产出后可用 {{name}} 在选择器、密钥、模板等参数中引用。',
    body: `## 写入变量
- 提取节点、模板节点、摘要节点（填写存入变量时）、Go 脚本节点（setVars）、注入节点（初始变量）
- 支持在密钥、密钥编码对应的密钥文本、IV、选择器、算法、注入变量值等参数中用 {{name}} 引用（每次执行时展开）

## 引用方式
- 模板节点：\`Bearer {{token}}\`
- 加密/解密节点：密钥填 {{key}}，IV 填 {{iv}}
- 字段选择器：如 {{field}}

## 边界
- 未定义的变量保持字面原样，不会报错
- 变量按图隔离，每张图每次执行都从空上下文开始（真实流量每张图重置；试算/触发同理）`
  },
  {
    id: 'concept-locate',
    category: 'concept',
    title: '字段定位（作用目标）',
    summary: '编解码、加解密、摘要节点可作用于整体 Body 或 JSON/表单/请求头/查询参数中的字段。',
    body: `## 五种位置
- 整体 Body：按原始字节读写，可处理任意二进制内容
- JSON 字段：JSON 路径，如 data.secret、list[0].token、a.b.c
- 表单字段：application/x-www-form-urlencoded 中的字段名，读写时做 URL 编解码
- 请求头：头名称（大小写不敏感）
- URL 查询参数：查询参数名，读写时做 URL 编解码

## 限制
字段级定位只能写入合法 UTF-8 文本；整体 Body 不受此限制，二进制结果请使用 hex/base64 输出编码或 raw 整体 Body。`
  },
  {
    id: 'concept-keys',
    category: 'concept',
    title: '密钥与编码约定',
    summary: '对称密钥按所选编码解析；RSA 支持 PEM/DER；SM2 用原始字节并可选密文顺序。',
    body: `## 编码选择
- 密钥编码 / IV 编码：UTF-8、Hex、Base64，按所选方式把参数文本解码为原始字节
- 数据输入/输出编码：auto（等同 raw）、raw、hex、base64

## 算法默认值
- 解密默认：输入 base64、输出 raw（UTF-8 文本）；整体 Body 且输入/输出 raw 时按原始字节处理
- 加密默认：输入 raw、输出 base64
- 对称 IV：CBC 为 16 字节，GCM 为 12 字节，ECB 不需要 IV
- SM4 仅支持 ECB（默认顺序）与 CBC，密钥 16 字节

## 非对称
- RSA：PEM（PKCS#1 / PKCS#8）或 base64/hex 编码的 DER；rsa 表示 PKCS#1 v1.5，另有 OAEP-SHA1 / OAEP-SHA256
- SM2：密钥为 hex/base64 原始字节（公钥 65 字节含 04 前缀，私钥 32 字节），密文顺序默认 C1C3C2

## 安全提醒
密钥可能以明文保存在配置与导出的 YAML 中，分享前请脱敏。`
  },
  {
    id: 'concept-go-protocol',
    category: 'concept',
    title: 'Go 脚本协议',
    summary: 'Go 脚本节点在独立子进程运行，标准库离线编译，通过 JSON 输入输出与宿主交互。',
    body: `## 入口签名
\`func transform(in *NodeInput) (*NodeOutput, error)\`

## 输入（NodeInput）
- hook、direction、method、url、statusCode、headers、bodyBase64、vars、params
- in.Body() 把 bodyBase64 解码为 []byte

## 输出（NodeOutput）
- bodyBase64（out.SetBody(bytes) 设置）、headers、setVars、log、error
- 未设置 bodyBase64 表示不改动 Body；setVars 写入的变量可在下游用 {{name}} 引用

## 运行限制
- Go 1.20+ 工具链，仅标准库，GOPROXY=off 离线编译
- 单脚本源码上限 128 KiB，按内容哈希缓存编译产物
- 受节点「超时（毫秒）」限制，默认 10 秒；panic 会被捕获并作为节点错误返回`
  },
  {
    id: 'concept-debug-live',
    category: 'concept',
    title: '调试面板与实时监听',
    summary: '试算/触发/真实流量（listenLive）的每节点步进输出都进入调试页签，编号为 #1、#2…',
    body: `## 记录的来源
- 试算：对样例报文运行当前图，每个节点输出一条步进记录，末尾附「最终输出」
- 触发：点击注入节点的 ▶，只运行注入节点及下游子图，同样逐步记录并附最终输出
- 真实：仅当调试节点开启 listenLive 且图已保存启用、命中真实触发钩子时，经 pipeline:debug 事件实时推送

## 面板能力
- 过滤范围：所有节点 / 已选节点 / 当前图
- 搜索：节点名、标签、URL、方法、状态码、变量键值与正文
- 展开条目可查看 method、url、status、headers、body、vars、error 与耗时
- 点击条目会在画布上定位并选中对应节点（当前图内）

## 上限
仅保留最近 300 条，可一键清空；内容不落盘。`
  },
  {
    id: 'concept-transfer',
    category: 'concept',
    title: 'YAML 导入导出与分享',
    summary: '支持单图与整份配置的 YAML 导出/导入；导入只写入草稿，确认保存后才生效。',
    body: `## 导出
工具条右侧「导出」可选择当前图或整份配置，单图导出会打包图中引用的 Go 脚本。导出的 YAML 可分享给其他使用者或用于备份。

## 导入
工具条右侧「导入」选择 YAML 文件后自动识别单图或整份配置：
- 单图：合并进当前图列表，ID 冲突时重新生成 ID 并重映射脚本引用
- 整份配置：可选合并（按 ID 去重）或替换（清空当前草稿后导入）

## 安全与生效
- 导入只写入当前草稿，点击工具栏「保存」后才会落盘生效
- 导出/导入内容可能包含明文密钥（加密/解密节点等），分享前请脱敏`
  },
  {
    id: 'concept-shortcuts',
    category: 'shortcut',
    title: '画布快捷键',
    summary: '画布专属快捷键：编辑、克隆、缩放与重置、撤销/重做、搜索、保存与试算；输入框聚焦时不触发。',
    body: `## 编辑
- Delete / Backspace：删除选中节点或连线
- Ctrl/Cmd + C / X / V：复制 / 剪切 / 粘贴（粘贴到鼠标位置或偏移 24px）
- Ctrl/Cmd + D：创建副本（偏移 24px）
- Ctrl/Cmd + A：全选节点；Esc：取消选择（右键菜单打开时先关闭菜单）
- 鼠标右键：节点菜单（编辑配置/启用禁用/复制/剪切/创建副本/删除/查看帮助）、连线菜单（删除连线）、空白菜单（添加节点▸/粘贴/全选/适应视图）
- Shift + 拖拽：框选多个节点

## 视图与侧栏
- Ctrl/Cmd + 滚轮 或 Ctrl/Cmd + + / -（也可直接按 + / -）：缩放
- 0 或 Ctrl/Cmd + 0：重设缩放为 100%
- 底部状态栏：左侧搜索节点（点击结果跳转并定位），右侧显示缩放比例、导航器（小地图）开关、缩放与适应视图按钮
- Ctrl/Cmd + Space：展开/收起右侧栏（配置/调试/帮助）；鼠标靠近左右侧栏边缘会浮现折叠把手，可收起/展开对应侧栏

## 撤销 / 重做
- Ctrl/Cmd + Z：撤销；Ctrl/Cmd + Shift + Z 或 Ctrl/Cmd + Y：重做
- 配置级快照历史（最多 50 步），连续输入 400ms 内合并为一步

## 全局
- Ctrl/Cmd + S：保存流水线配置（输入框聚焦时也生效）
- Ctrl/Cmd + F：聚焦底部状态栏的节点搜索
- Ctrl/Cmd + Enter：打开并执行当前图试算（弹窗或输入框聚焦时不触发）`
  }
]
