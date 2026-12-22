# dingdong-ui 公共组件库

`dingdong-ui` 是叮咚的 Vue 3 + Tailwind 公共组件库，独立成仓并发布到 npm，供主应用、插件与后续项目
复用同一套组件、图标与主题。本文件是消费方接入说明；组件代码与发布流程见该仓库 README。

- 仓库：`GitHubNull/dingdong-ui`（图标子系统独立为 `GitHubNull/dingdong-icons`）
- 版本：`0.10.3`（npm 固定版本依赖；图标库 `dingdong-icons@0.5.0` 随 dependencies 自动安装，365 个 `dd-*` / 10 组）
- 许可：MIT

## 1. 包结构

```
src/components/ui/        组件分包：basic/form/display/feedback/navigation/layout/icon
src/components/ui/icon/   兼容转发 dingdong-icons（DdIcon、十组清单、注册表、ddIconComponent、ddMonoIconComponent、ddCompatIcons）
src/assets/styles/        Tailwind 组件层样式
src/composables/          useVirtualRows、useDensity（共享 Symbol.for('dingdong.density')）
src/i18n/messages/        zh-CN / en-US 的 ui、common 词条
tailwind.preset.js        主题色、字体与工具类预设
styles.css                Tailwind 入口（@import 组件层样式）
```

包以**源码**形式发布（`.vue` + `.ts`），由消费方 Vite 编译；`dingdong-icons` 已将 SVG 预编译为
纯 TS 字符串表，无需为其配置 `optimizeDeps.exclude`。

## 2. 安装与构建配置

```bash
# 在消费方工程（固定版本，不跨 minor 漂移）
pnpm add dingdong-ui@0.10.3 dingdong-icons@0.5.0 vue vue-i18n @remixicon/vue
```

Vite：

```ts
resolve: { dedupe: ['vue', 'vue-i18n'] },
optimizeDeps: { exclude: ['dingdong-ui'] }
```

`optimizeDeps.exclude: ['dingdong-ui']` 用于源码 SFC；包内导入全部为相对路径，**不需要**为 `@` 配置别名。

Tailwind：

```js
import uiPreset from 'dingdong-ui/tailwind.preset.js'

export default {
  presets: [uiPreset],
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    './node_modules/dingdong-ui/src/**/*.{vue,ts,js}',
    './node_modules/dingdong-icons/src/**/*.{vue,ts,js}'
  ]
}
```

样式入口：`import 'dingdong-ui/styles.css'`。**主应用例外**：主应用使用自有主题变量管线
（`src/frontend/src/styles/theme.css` / `theme-dark.css`），**不导入** `styles.css`，靠自身
Tailwind 管线 + content 扫描库源码生成库组件样式，避免整份 Tailwind base/utilities 重复打进产物。

## 3. 组件与导入

```vue
<script setup lang="ts">
import { GButton, GSearchInput } from 'dingdong-ui/components/basic'
import { GTable, GEmpty } from 'dingdong-ui/components/display'
import { GModal, GToast } from 'dingdong-ui/components/feedback'
</script>
```

当前 `exports` 不支持省略 `index.ts` 的目录导入，请使用完整路径（如
`dingdong-ui/components/basic/index.ts`）或具体文件路径，避免根 barrel 拉入全部组件。
图标推荐新代码直接从 `dingdong-icons` 导入；库内通用图标使用库内 `src/components/ui/icon/ddCompatIcons.ts`（主应用对应 `src/frontend/src/components/ui/icon/ddCompatIcons.ts`）（基于 `ddMonoIconComponent`/`ddIconComponent`，默认 24px；混合图标保留品牌点缀，纯点缀与语义状态图标单色跟随 `currentColor`）。

## 4. 词条（i18n）

包内组件使用 `ui.*` / `common.*` 词条，默认词条随包提供：

```ts
import { createI18n } from 'vue-i18n'
import { messages } from 'dingdong-ui/i18n'

const i18n = createI18n({ legacy: false, locale: 'zh-CN', fallbackLocale: 'en-US', messages })
```

消费方可用自己的同名词条覆盖/扩展；也可只导入 `dingdong-ui/i18n/zh-CN/ui.json` 等单文件。

## 5. 版本与发布

- 修改组件 props/事件/样式视为公共 API 变更，需升版本并同步主应用与插件。
- 发布流程：仓库 CI 在 `v*` tag 上通过 npm Trusted Publishing（OIDC）执行 `npm publish --access public`，
  无需 `NPM_TOKEN`；发布后消费方改用固定版本依赖，不回滚已发布版本。

## 6. 主应用接入状态（0.10.3）

- 主应用以固定版本依赖 `dingdong-ui@0.10.3` + `dingdong-icons@0.5.0`：全部业务组件（基础/反馈/导航/表单/布局/展示）统一深路径导入 `dingdong-ui/components/<域>/<组件>.vue`；旧本地组件 fork `src/frontend/src/components/ui` 已删除（仅保留 `components/ui/icon/*` 图标兼容转发层）；应用专属 `GEmptyAction`/`GMultiSelect` 位于 `components/common/ui/`。
- 报文查看器全面换库：`components/repeater/HttpMessageViewer.vue` / `HttpMessageSection.vue` 为薄适配层，内核为 `GHttpMessageViewer / GHttpMessagePanel / GHttpMessageToolbar`（按侧视图/编辑、keepAlive、extraViews 动态页签、contextMenu 策略、fontSettings、徽标、banner slot）；hex/render 套件（`GHttpHexView`/`GHttpRenderView`）与 hex 编辑/小地图、媒体/源码/解压能力已入库。应用保留 `utils/httpEditor/`（共享 CodeMirror 语法高亮，供并发测试编辑器与完整长图截图）与 `styles/theme.css` 的 `--g-http-tok-* → --dd-tok-*` 映射。
- 0.10.0 同时回迁 `GSelect` 自绘弹层（WebKitGTK 修复）、`GModal` draggable/resizable/maximizable/zIndex、`GTable` activeRowKey/受控排序/sortValue/row-click 第三参+守卫、`GNumberInput stepOnly`、`GCodeEditor fill`，并导出 `GToast`/`GButtonGroup`/`GSimpleColorPicker`；库内样式不再写死主题 hex，统一走 `--c-*` 变量与浅色 fallback（详见库 CHANGELOG）。
- 其它替换：原生 select→GSelect、`PipelineGraphSearch`→GSearchInput、`ProxyModule/TargetModule`→GViewStack、分栏→`AppSplitter`（库 GSplitter，旧 `dingdong_*_layout` 自动迁移为 `dingdong_split:<module>:left|top`）、简单配置表→GDataTable、虚拟列表→库 GVirtualList、Toast→库 `useToast`/GToast、确认框→GConfirm。
- 图标子系统单点收敛：本地 `components/ui/icon/*`（含 134 个 `ddCompatIcons.ts` 兼容组件）与 `utils/fasIconMap.ts` 保留兼容转发；业务与测试不再直接导入 `@remixicon/vue`，无等价 `dd-*` 的展示站示例图标登记于 `dingdong-icons/docs/icon-gap-list.md`。

## 7. 约束

- 只放**通用** UI 组件与主题；业务组件、store、IPC 不得进入本库。
- 不得依赖主应用路径别名或主应用代码；包内导入保持相对路径。
- 视觉改动需同时验证主应用（WebKitGTK 打包产物）与插件工作区（iframe）。
