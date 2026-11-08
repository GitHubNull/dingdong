# DingdongUI 组件库

一个基于 Vue 3 + TypeScript + TailwindCSS 的组件库，专为 Dingdong 项目设计。
本文件所列组件以各包 `index.ts` 实际导出为准。

## 📦 组件分包架构

### 🔧 basic/ - 基础组件包
**基础表单控件和交互元素**
- `GButton` - 按钮组件
- `GButtonGroup` - 按钮组
- `GInput` - 文本输入框
- `GTextarea` - 多行文本输入框
- `GSelect` - 下拉选择框
- `GNumberInput` - 数字输入框（样式在 `GNumberInput.styles.css`）
- `GCheckbox` - 复选框
- `GRadio` - 单选框
- `GSwitch` - 开关切换

### 📝 form/ - 表单组件包
**复杂表单组件和表单容器**
- `GForm` - 表单容器
- `GFormItem` - 表单项包装器
- `GFieldset` - 字段分组
- `GValidation` - 校验提示
- `GSearchInput` - 搜索输入框
- `GCodeEditor` - 代码编辑器
- `GColumnConfigEditor` - 列配置编辑器
- `GSimpleColorPicker` - 简易颜色选择器

### 📊 display/ - 数据展示包
**数据展示和可视化组件**
- `GCard` - 卡片容器
- `GPanel` / `GPanelHeader` - 面板容器与面板头
- `GTable` - 数据表格（样式在 `GTable.styles.css`）
- `GBadge` - 徽章标记
- `GProgress` - 进度条
- `GAvatar` - 头像组件
- `GAccordion` - 手风琴折叠
- `GEmpty` - 空态占位
- `GSkeleton` - 骨架屏
- `GStatusBar` - 状态条
- `GToolbar` - 工具条
- `GVirtualList` - 虚拟滚动列表

### 🧭 navigation/ - 导航组件包
**导航和页面定位组件**
- `GTabs` - 选项卡导航
- `GTabPanel` - 选项卡面板
- `GBreadcrumb` - 面包屑导航
- `GPagination` - 分页器（样式在 `GPagination.styles.css`）
- `GDrawer` - 抽屉

### 📐 layout/ - 布局组件包
**布局和空间分割组件**
- `GSplitter` - 分割器布局（样式在 `GSplitter.styles.css`）

### 💬 feedback/ - 反馈组件包
**用户反馈和交互组件**
- `GModal` - 模态弹窗
- `GConfirm` - 确认对话框
- `GAlert` - 警告条
- `GMessage` - 消息提示
- `GToast` - 轻提示
- `GLoading` - 加载态
- `GSpinner` - 加载圈
- `GTooltip` - 提示气泡
- `GDropdown` / `GDropdownItem` - 下拉菜单

### 🗂️ types/ - 类型定义
按组件域拆分的类型（`basic/form/display/navigation/feedback/layout/common`），
统一从 `@/components/ui/types` 导出。

## 🚀 使用方式

```typescript
import { GButton, GInput, GTable } from '@/components/ui'
// 或按包导入
import { GButton, GInput } from '@/components/ui/basic'
import { GForm, GFormItem } from '@/components/ui/form'
import { GTable, GCard } from '@/components/ui/display'
```

## 💡 设计约定

- 样式全部 Tailwind 原子类；同名工具类的选择器不要 `@apply` 同名工具类
  （如 `.truncate { @apply truncate }` 生产构建报循环依赖），手写等效 CSS。
- 组件内文案走 vue-i18n（`useI18n()` 的 `t`），键加到
  `src/frontend/src/i18n/messages/{zh-CN,en-US}/` 对应域文件，两侧同步；
  不翻译原始报文等内容性文本。
- `defineProps`/`defineEmits` 是编译器宏，不要从 `vue` 导入；
  `withDefaults(defineProps())` 默认值不能引用局部变量（如 `t(...)`），在模板里回退。
- 组件不直接 `invoke`，通信经 `ipcApiService`；跨组件状态只经 store。

## 🏗️ 技术栈

Vue 3（Composition API）+ TypeScript + TailwindCSS + vue-i18n 11。
