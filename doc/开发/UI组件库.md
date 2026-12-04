# dingdong-ui 公共组件库

`dingdong-ui` 是叮咚的 Vue 3 + Tailwind 公共组件库，独立成仓，供主应用、插件与后续项目
复用同一套组件、图标与主题。本文件是消费方接入说明；组件代码与发布流程见该仓库 README。

- 仓库：`GitHubNull/dingdong-ui`
- 本地路径：`/home/wgh/dev/vue_dev/dingdong-ui`
- 版本：0.6.0（主应用 vendor `src/frontend/vendor/dingdong-ui-0.6.0.tgz`；尚未发布 npm，
  消费方使用 vendored tarball）
- 许可：MIT

## 1. 包结构

```
src/components/ui/        组件分包：basic/form/display/feedback/navigation/layout/icon
src/assets/icons/         DdIcon SVG（线性 + solid 实心）
src/assets/styles/        Tailwind 组件层样式
src/composables/          useVirtualRows（`@dingdong/ui/src/composables/useVirtualRows`）
src/composables/useToast  toast 单例（`@dingdong/ui/composables/useToast`）
src/i18n/messages/        zh-CN / en-US 的 ui、common 词条
tailwind.preset.js        主题色、字体与工具类预设
styles.css                Tailwind 入口（@import 组件层样式）
```

包以**源码**形式发布（`.vue` + `.ts`），由消费方 Vite 编译；peerDependencies 为
`vue`、`vue-i18n`、`@remixicon/vue`。

## 2. 安装与构建配置

npm 发布前（当前）：

```bash
# 在消费方工程
pnpm add file:vendor/dingdong-ui-0.6.0.tgz
# 或直接 pnpm pack 本仓库后安装生成的 tgz
```

发布后：

```bash
pnpm add dingdong-ui vue vue-i18n @remixicon/vue
```

Vite：

```ts
resolve: { dedupe: ['vue', 'vue-i18n'] },
optimizeDeps: { exclude: ['dingdong-ui'] }
```

`optimizeDeps.exclude` 是必须的：DdIcon 使用 `import.meta.glob` 载入随包 SVG，预打包会破坏
glob；包内导入全部为相对路径，**不需要**为 `@` 配置别名。

Tailwind：

```js
import uiPreset from 'dingdong-ui/tailwind.preset.js'

export default {
  presets: [uiPreset],
  content: [
    './index.html',
    './src/**/*.{vue,ts}',
    './node_modules/dingdong-ui/src/**/*.{vue,ts,js}'
  ]
}
```

样式入口：`import 'dingdong-ui/styles.css'`。**主应用例外**：库的
`src/assets/styles/` 与主应用 `src/frontend/src/assets/styles/` 逐字节同源，
主应用**不导入** `styles.css`，靠自身 Tailwind 管线 + content 扫描库源码生成库组件样式，
避免整份 Tailwind base/utilities 重复打进产物。

## 3. 组件与导入

```vue
<script setup lang="ts">
import { GButton, GSearchInput } from 'dingdong-ui/components/basic'
import { GTable, GEmpty } from 'dingdong-ui/components/display'
import { GModal, GToast } from 'dingdong-ui/components/feedback'
</script>
```

建议按目录深路径导入，避免根 barrel 拉入全部组件。图标用 `DdIcon`
（`dingdong-ui/components/icon`），通用控件图标仍可用 `@remixicon/vue` 按需导入。

## 4. 词条（i18n）

包内组件使用 `ui.*` / `common.*` 词条，默认词条随包提供：

```ts
import { createI18n } from 'vue-i18n'
import { messages } from '@dingdong/ui/i18n'

const i18n = createI18n({ legacy: false, locale: 'zh-CN', fallbackLocale: 'en-US', messages })
```

消费方可用自己的同名词条覆盖/扩展；也可只导入
`@dingdong/ui/i18n/zh-CN/ui.json` 等单文件。插件工程的做法是以包词条为基底，
追加插件自有词条（见 `sqlmapWebUIDDClient/ui-src/src/i18n.ts`）。

## 5. 版本与发布

- 修改组件 props/事件/样式视为公共 API 变更，需升版本并同步主应用与插件。
- 发布流程：本仓库 CI 在 `v*` tag 上执行 `pnpm publish --access public`，需要仓库 Secrets
  配置 `NPM_TOKEN`，且 npm 账号拥有 `@dingdong` scope。
- 发布后消费方改用固定版本依赖；升级走显式版本号，不回滚已发布版本。

## 6. 主应用接入状态

主应用自 0.6.0 起**已接入本库**（vendor tgz + tailwind preset/content + vite dedupe，
新增组件可直接从 `dingdong-ui/components/*` 导入；首个消费点是报文区工具面板
`HttpMessageToolsPanel`）。存量本地 `src/frontend/src/components/ui`（约 86 个文件）
暂未整体迁移：计划用 Vite/TS 别名把 `@/components/ui` 映射到包内路径，保持现有导入不变，
并同步 i18n 基底词条、图标校验脚本与行数门禁配置。
在完成整体切换前，主应用与组件库存在两份同源 UI 代码，改动公共组件时需要两边同步。

## 7. 约束

- 只放**通用** UI 组件与主题；业务组件、store、IPC 不得进入本库。
- 不得依赖主应用路径别名或主应用代码；包内导入保持相对路径。
- 视觉改动需同时验证主应用（WebKitGTK 打包产物）与插件工作区（iframe）。
