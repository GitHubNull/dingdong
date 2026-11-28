# 插件 UI 开发（Vue 3 + Vite）

叮咚插件 UI 支持两种形态：默认的 inline 三文件，以及面向现代前端工程的 `ui.mode: static`
静态资源目录。后者可承载 Vue 3 + TypeScript + Vite + Tailwind 构建产物，适合功能较多的
插件工作区。协议与限额总表见 [`../ai/插件系统.md`](../ai/插件系统.md)。

## 1. inline 与 static 对比

| 维度 | inline（默认） | static |
|---|---|---|
| manifest | `ui.entry: ui/index.html` | `ui.entry: ui/index.html` + `ui.mode: static` |
| 导入内容 | entry HTML + 可选 `ui/style.css`、`ui/script.js` | 递归导入整个 `ui/` 树 |
| 渲染方式 | 前端拼 `srcdoc` 注入桥 | loopback 静态服务 + iframe `src=` |
| 适用 | 单页小工具、无构建 | Vue/Vite/Tailwind 工程、多页面与分包 |
| 限额 | 单文件 ≤256 KiB，总量 ≤1 MiB | 单文件 ≤4 MiB，总量 ≤16 MiB，≤512 文件 |

static 模式的静态服务只绑定 `127.0.0.1`，入口形如
`http://127.0.0.1:<随机端口>/p/<token>/<pluginId>/index.html`；服务端校验 token 与 Host、
规范化路径、只读插件 `ui/` 目录、仅允许 GET/HEAD，并附加 `no-store`/`nosniff`/
`no-referrer` 与 `Access-Control-Allow-Origin: *`。入口 HTML 由服务端注入桥脚本，插件页面
无需自己引入桥。

## 2. 工程骨架

```
my-plugin/
├── plugin.yaml            # ui.mode: static, ui.entry: ui/index.html
├── main.go
└── ui-src/
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── index.html
    └── src/{main.ts,App.vue,...}
```

Vite 关键配置（产物直接写入插件根 `ui/`）：

```ts
export default defineConfig({
  base: './',                        // 入口在深层 URL，必须相对
  build: {
    outDir: '../ui',
    emptyOutDir: true,
    minify: false,                   // 便于排查；体积允许时也可开启
    sourcemap: false
  },
  resolve: { dedupe: ['vue', 'vue-i18n'] },
  optimizeDeps: { exclude: ['@dingdong/ui'] }
})
```

Tailwind 使用 `@dingdong/ui` preset，并扫描包内组件：

```js
import uiPreset from '@dingdong/ui/tailwind.preset.js'

export default {
  presets: [uiPreset],
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    './node_modules/@dingdong/ui/src/components/ui/**/*.{vue,ts}'
  ]
}
```

入口同时引入组件库样式与词条：

```ts
import '@dingdong/ui/styles.css'
import { messages } from '@dingdong/ui/i18n'
```

`@dingdong/ui` 的组件清单、图标与发布方式见 [`UI组件库.md`](UI组件库.md)。

## 3. 桥与沙箱限制

iframe 为 `sandbox="allow-scripts"`（无 `allow-same-origin`），页面是**不透明源**：

- 不能访问主应用 DOM / localStorage / sessionStorage；状态请放插件 Go 侧或 `dingdong.getConfig`。
- 不能直接 `fetch` 宿主 IPC；一切能力经 `window.dingdong`。
- 必须等待桥就绪再发请求（握手前消息会被父页丢弃）：

```ts
window.addEventListener('dingdong-ready', async () => {
  const cfg = await dingdong.getConfig()
  await dingdong.setConfig({ ...cfg, apiKey: 'new' })   // 触发 onConfigChanged
  const data = await dingdong.call('myAction', { a: 1 }) // 调 Go onAction
  dingdong.log('hello')                                  // 全局日志 target=plugin_ui
  await dingdong.copyText('copied')                      // 写剪贴板
  await dingdong.saveFile('export.json', '{"a":1}')      // 触发保存
})
```

| 方法 | 说明 |
|---|---|
| `getConfig()` | 读取插件配置（`config.yaml`） |
| `setConfig(cfg)` | 保存配置并热推送 `onConfigChanged` |
| `call(action, payload)` | 调 Go `onAction`，返回解析后的 `data`；`ok:false` 时抛错 |
| `log(message)` | 写全局日志（≤4 KiB，录制关闭时丢弃） |
| `copyText(text)` | 写系统剪贴板（沙箱 iframe 无剪贴板权限） |
| `saveFile(name, content)` | 打开保存对话框并写入文本文件 |
| `pickDirectory()` | 打开目录选择对话框，返回绝对路径（浏览器调试桥不支持） |
| `pickFile()` | 打开文件选择对话框，返回绝对路径（浏览器调试桥不支持） |
| `sendToComparer(text, label?)` | 把任意文本追加到报文比较模块左侧候选列表（`label` 为条目名），宿主自动切到比较模块 |

浏览器调试桥不桥接 `log_plugin_ui_message` 等写命令，桥下 `dingdong.log` 静默失败。

## 4. 右键动作与工作区收件箱

manifest 动作字段：

```yaml
actions:
  - id: quickSubmit
    title: 立即提交
    group: 扫描
    sendTarget: true
  - id: configureAndSubmit
    title: 配置后提交...
    group: 扫描
    sendTarget: true
    openWorkspace: true
  - id: submitSingle
    title: 仅单选提交
    group: 会话
    sendTarget: true
    singleSelectionOnly: true
    openWorkspace: true
```

`group` 相同的动作在「发送到插件」中聚合为二级子菜单（单插件：插件名标题 + 分组；
多插件：插件 → 分组）；缺省平铺。多选时每个动作右侧显示 `n/m 可扫描` 徽标。

宿主把请求快照（`request` + `delivery{actionId,requestId}`）直接投给对应 action。若动作需要
"先投递、打开工作区、用户在对话框里确认"，推荐插件自建内存收件箱：

1. Go action 把请求转成 raw 报文入队，返回 `{ok:true,data:{deliveryId}}`。
2. 工作区启动后轮询普通 action `inboxPull`，按 `action` 字段弹出对应对话框。
3. 用户完成后调 `inboxAck` 删除条目（TTL 到期也会自动清理）。

参考实现：[sqlmapWebUIDDClient](https://github.com/GitHubNull/sqlmapWebUIDDClient)
（本地联调路径 `/home/wgh/dev/vue_dev/sqlmapWebUIDDClient`）的 `inbox.go`、`ui-src/src/App.vue`
与 `ui-src/src/components/*Dialog.vue`。

## 5. 构建、导入与调试

```bash
cd ui-src
pnpm install --frozen-lockfile
pnpm test
pnpm build            # 产物写入 ../ui
```

- `ui/` 是构建产物，必须随插件源码提交；叮咚导入时会**复制**整个插件目录，改动后需
  移除并重新导入。
- 静态资源路径必须与 `index.html` 相对（Vite `base: './'`），否则深层 URL 下会 404。
- 静态服务没有 SPA history fallback：多页请输出真实文件，单页路由请用 hash 模式。
- 调试方式：
  - 在隔离浏览器直接打开 `get_plugin_ui` 返回的 `entryUrl`（含 token，仅本机有效）；
  - 或保留一个 `harness.html` 页面用假桥（mock `dingdong` 方法）开发对话框交互，注意
    不要把它提交进插件 `ui/`；
  - 端到端仍以叮咚工作区真实渲染为准（主应用 CSP 已放开 `frame-src` 到 loopback）。

## 6. 常见问题

| 现象 | 处理 |
|---|---|
| iframe 空白 / 被 CSP 拦截 | 确认宿主 `src/frontend/index.html` 的 `frame-src` 含 loopback；静态服务端口被防火墙拦截时仅本机可访问 |
| 资源 404 | 检查 Vite `base` 与产物是否在 `ui/` 下、入口是否在 `ui/index.html` |
| 页面样式丢失 | Tailwind `content` 是否包含 `node_modules/@dingdong/ui/src/components/ui/**`，是否引入 `@dingdong/ui/styles.css` |
| 请求桥无响应 | 是否等待 `dingdong-ready`；动作是否已在 manifest `actions` 声明（普通 action 透传不要求） |
| 导入报体积超限 | static UI 单文件 ≤4 MiB、总量 ≤16 MiB、≤512 文件；拆 chunk 或关闭 sourcemap |
