# DingdongUI 组件库

一个基于 Vue 3 + TypeScript + TailwindCSS 的现代化组件库，专为 Dingdong 项目设计。

## 📦 组件分包架构

组件库采用模块化分包设计，按功能和用途进行分类：

### 🔧 basic/ - 基础组件包
**基础表单控件和交互元素**
- `GButton` - 按钮组件
- `GInput` - 文本输入框
- `GTextarea` - 多行文本输入框
- `GSelect` - 下拉选择框
- `GCheckbox` - 复选框
- `GRadio` - 单选框
- `GSwitch` - 开关切换

### 📝 form/ - 表单组件包
**复杂表单组件和表单容器**
- `GForm` - 表单容器
- `GFormItem` - 表单项包装器
- `GNumberInput` - 数字输入框
- `GSearchInput` - 搜索输入框
- `GCodeEditor` - 代码编辑器
- `GSlider` - 滑块选择器
- `GColorPicker` - 颜色选择器
- `GDatePicker` - 日期选择器

### 📊 display/ - 数据展示包
**数据展示和可视化组件**
- `GCard` - 卡片容器
- `GPanel` - 面板容器
- `GTable` - 数据表格
- `GBadge` - 徽章标记
- `GProgress` - 进度条
- `GAvatar` - 头像组件
- `GAccordion` - 手风琴折叠

### 🧭 navigation/ - 导航组件包
**导航和页面定位组件**
- `GTabs` - 选项卡导航
- `GTabPanel` - 选项卡面板
- `GBreadcrumb` - 面包屑导航

### 📐 layout/ - 布局组件包
**布局和空间分割组件**
- `GSplitter` - 分割器布局

### 💬 feedback/ - 反馈组件包
**用户反馈和交互组件**
- `GModal` - 模态弹窗
- `GTooltip` - 提示气泡
- `GDropdown` - 下拉菜单
- `GDropdownItem` - 下拉菜单项

## 🚀 使用方式

### 完整导入
```typescript
import { GButton, GInput, GTable } from '@/components/ui'
```

### 分包导入
```typescript
import { GButton, GInput } from '@/components/ui/basic'
import { GForm, GFormItem } from '@/components/ui/form'
import { GTable, GCard } from '@/components/ui/display'
```

### 类型导入
```typescript
import type { TableColumn, FormRule, BreadcrumbItem } from '@/components/ui'
```

## 💡 设计理念

### 🎨 TailwindCSS 优先
- 所有样式使用 TailwindCSS 实现
- 统一的设计系统和主题配置
- 高度可定制的外观样式

### 🔧 TypeScript 支持
- 完整的 TypeScript 类型定义
- 严格的类型检查和智能提示
- 优秀的开发体验

### 📦 模块化设计
- 按功能分包，便于按需加载
- 组件间低耦合，高内聚
- 清晰的依赖关系

### ♻️ 组件复用
- 统一的组件 API 设计
- 一致的属性命名和事件处理
- 最大化的代码复用性

## 🏗️ 技术栈

- **Vue 3** - 渐进式 JavaScript 框架
- **TypeScript** - 类型安全的 JavaScript 超集
- **TailwindCSS** - 实用优先的 CSS 框架
- **Composition API** - Vue 3 组合式 API

## 📝 组件规范

### 命名规范
- 组件名称以 `G` 前缀开头
- 使用 PascalCase 命名
- 语义化的组件名称

### 属性规范
- 使用 TypeScript 接口定义 Props
- 提供合理的默认值
- 支持常用的尺寸和状态变体

### 事件规范
- 使用 `defineEmits` 定义事件
- 语义化的事件名称
- 传递有意义的事件参数

### 样式规范
- 使用 `@apply` 指令复用样式
- 统一的尺寸、颜色、间距系统
- 支持暗色模式和主题定制

## 🔄 版本信息

- **当前版本**: 1.0.0
- **包名**: DingdongUI
- **更新日期**: 2025-07-11