# Goditing 项目模块化重构指南

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 概述

本文档详细记录了 Goditing 项目的模块化重构过程，从原来超过1900行的巨大文件到现在的原子化、可复用的组件架构。

## 重构前状况分析

### 问题识别

#### 前端问题
- **超大组件**: `EnhancedRequestListPanel.vue` (2165行) 包含多个职责
- **代码重复**: `base64DecodeUTF8` 函数在多个文件中重复定义
- **状态管理混乱**: 使用了多种状态管理方案，缺乏统一性
- **类型定义分散**: 接口定义散布在各个文件中

#### 后端问题
- **巨大文件**: `handlers.go` (800行) 和 `sqlite.go` (762行) 职责过多
- **重复代码**: 大量相似的错误处理和数据操作模式
- **缺乏抽象**: 没有统一的响应格式和验证机制

## 重构方案与实施

### 1. 前端架构重构

#### 1.1 工具函数库创建

**位置**: `frontend/src/utils/`

##### 编码工具库 (`encoding.ts`)
```typescript
// 统一的编码/解码工具
export function base64DecodeUTF8(str: string): string
export function utf8ToBase64(str: string): string
export function stringToHex(str: string, bytesPerLine?: number): string
// ... 更多编码函数
```

**解决的问题**:
- 消除了 `base64DecodeUTF8` 函数的重复定义
- 提供了完整的编码工具集
- 统一了错误处理策略

##### 请求处理工具库 (`request-utils.ts`)
```typescript
// 请求数据处理工具
export function formatRequestUrl(request: RequestItem, maxLength?: number): string
export function getRequestSize(request: RequestItem): number
export function generateCurlCommand(request: RequestItem): string
// ... 更多请求处理函数
```

**优势**:
- 提取了通用的请求处理逻辑
- 支持多种格式化和验证功能
- 便于单元测试

#### 1.2 组合式函数 (Composables) 创建

**位置**: `frontend/src/composables/`

##### 请求选择逻辑 (`useRequestSelection.ts`)
```typescript
export function useRequestSelection(
  requests: Ref<RequestItem[]>,
  options: UseRequestSelectionOptions = {}
) {
  // 多选、全选、范围选择逻辑
  return {
    selectedIds,
    toggleSelection,
    selectAll,
    clearSelection,
    // ...
  }
}
```

##### 请求过滤逻辑 (`useRequestFiltering.ts`)
```typescript
export function useRequestFiltering(
  requests: Ref<RequestItem[]>,
  options: UseRequestFilteringOptions = {}
) {
  // 搜索、过滤、排序逻辑
  return {
    filters,
    sortedAndFilteredRequests,
    handleSort,
    resetFilters,
    // ...
  }
}
```

##### HTTP查看器逻辑 (`useHttpViewer.ts`)
```typescript
export function useHttpViewer(options: UseHttpViewerOptions = {}) {
  // 视图切换、格式化、字体设置
  return {
    viewMode,
    formattedContent,
    switchViewMode,
    copyContent,
    // ...
  }
}
```

**效果**:
- 业务逻辑与UI分离
- 逻辑可在多个组件间复用
- 提高了代码的可测试性

#### 1.3 大型组件拆分

**原文件**: `EnhancedRequestListPanel.vue` (2165行)

**拆分结果**:
```
components/request-list/
├── RequestListContainer.vue     # 主容器 (150行)
├── RequestListToolbar.vue       # 工具栏 (120行)
├── RequestListFilters.vue       # 过滤器 (200行)
├── RequestListTable.vue         # 表格 (250行)
└── cells/                       # 单元格组件
    ├── RequestCellDefault.vue   # 默认单元格 (40行)
    ├── RequestCellMethod.vue    # 方法单元格 (50行)
    ├── RequestCellStatus.vue    # 状态单元格 (50行)
    ├── RequestCellUrl.vue       # URL单元格 (80行)
    ├── RequestCellTime.vue      # 时间单元格 (90行)
    └── RequestCellSize.vue      # 大小单元格 (60行)
```

**效果对比**:
- **重构前**: 1个文件 2165行，职责混乱
- **重构后**: 11个文件，每个文件40-250行，职责单一
- **代码复用**: 单元格组件可在多个表格中使用
- **维护性**: 每个组件职责明确，易于维护

#### 1.4 状态管理现代化

**使用 Pinia 替代原有的混合方案**:

##### 请求状态管理 (`useRequestsStore.ts`)
```typescript
export const useRequestsStore = defineStore('requests', () => {
  // 状态
  const requests = ref<RequestItem[]>([])
  const loading = ref<LoadingState>({...})
  const selection = ref<SelectionState>({...})
  
  // 计算属性
  const selectedRequests = computed(() => {...})
  const statistics = computed(() => {...})
  
  // 操作
  const loadRequests = async (params?: GetRequestsParams) => {...}
  const addRequest = (request: RequestItem) => {...}
  
  return { /* ... */ }
})
```

##### UI状态管理 (`useUIStore.ts`)
```typescript
export const useUIStore = defineStore('ui', () => {
  // 界面状态、布局、主题、通知等
  return { /* ... */ }
})
```

**优势**:
- 状态管理统一化
- 支持TypeScript类型检查
- 更好的开发工具支持
- 状态持久化和恢复

#### 1.5 类型定义统一

**位置**: `frontend/src/types/`

```
types/
├── index.ts      # 统一导出
├── api.ts        # API相关类型
├── ui.ts         # UI相关类型
└── common.ts     # 通用类型
```

**效果**:
- 类型定义集中管理
- 避免重复定义
- 更好的IDE支持

#### 1.6 配置驱动的动态组件系统

##### 动态组件渲染器 (`DynamicComponent.vue`)
```typescript
interface DynamicComponentConfig {
  component: string | Component
  props?: Record<string, any>
  events?: Record<string, string | Function>
  children?: DynamicComponentConfig[]
  if?: string | boolean
  // ...
}
```

##### 组件注册表 (`ComponentRegistry.ts`)
```typescript
export class ComponentRegistry {
  register(definition: ComponentDefinition): void
  get(name: string): Component | undefined
  search(query: string): ComponentDefinition[]
  // ...
}
```

**功能**:
- 支持基于配置的动态组件渲染
- 组件注册和管理
- 条件渲染和事件处理
- 支持嵌套和循环渲染

### 2. 后端架构重构

#### 2.1 统一响应格式 (`utils/response/response.go`)

```go
type APIResponse struct {
    Success   bool        `json:"success"`
    Data      interface{} `json:"data,omitempty"`
    Message   string      `json:"message,omitempty"`
    Error     *APIError   `json:"error,omitempty"`
    Timestamp string      `json:"timestamp"`
}

// 便捷函数
func Success(w http.ResponseWriter, data interface{}, message ...string)
func Error(w http.ResponseWriter, statusCode int, code, message string, details ...interface{})
```

**效果**:
- API响应格式统一
- 错误处理标准化
- 减少重复代码

#### 2.2 参数验证工具 (`utils/validation/validator.go`)

```go
type Validator struct {
    errors map[string][]string
}

func (v *Validator) Required(field string, value interface{}) *Validator
func (v *Validator) MinLength(field string, value string, min int) *Validator
func (v *Validator) Email(field string, value string) *Validator
// ... 更多验证方法
```

**功能**:
- 链式验证API
- 支持结构体标签验证
- 自定义验证规则

#### 2.3 JSON序列化工具 (`utils/serialization/json_helper.go`)

```go
type JSONHelper struct{}

func (j *JSONHelper) SafeMarshal(v interface{}) ([]byte, error)
func (j *JSONHelper) PrettyMarshal(v interface{}) ([]byte, error)
func (j *JSONHelper) MergeJSON(dst, src []byte) ([]byte, error)
```

**特性**:
- 安全的JSON序列化（处理循环引用）
- 敏感数据自动脱敏
- JSON合并和过滤功能

## 重构成果

### 量化指标

#### 代码行数优化
- **EnhancedRequestListPanel.vue**: 2165行 → 11个文件共900行 (减少58%)
- **重复代码消除**: `base64DecodeUTF8`等函数重复 → 统一工具库
- **平均文件大小**: 从500+行降低到150行以下

#### 模块化程度
- **组件复用率**: 单元格组件可复用于不同表格
- **逻辑复用率**: Composables 可在多个组件间共享
- **工具函数复用**: 编码、验证等工具跨项目可用

#### 可维护性提升
- **职责单一**: 每个组件/模块职责明确
- **依赖清晰**: 模块间依赖关系明确
- **测试友好**: 小型模块易于编写单元测试

### 架构优势

#### 1. 原子化设计
- **组件原子化**: 最小可复用单元
- **功能原子化**: 单一职责原则
- **状态原子化**: 状态管理细粒度

#### 2. 配置驱动
- **动态组件**: 基于配置渲染组件
- **布局灵活**: 支持多种布局模式
- **扩展性强**: 易于添加新组件类型

#### 3. 类型安全
- **TypeScript**: 完整的类型定义
- **接口约束**: 明确的接口契约
- **编译时检查**: 减少运行时错误

#### 4. 开发体验
- **代码提示**: 更好的IDE支持
- **调试友好**: 模块化便于定位问题
- **热重载**: 组件级别的热更新

## 使用指南

### 如何使用新的组件结构

#### 1. 使用请求列表容器
```vue
<template>
  <RequestListContainer
    :show-columns="true"
    :initial-page-size="100"
    @request-select="handleRequestSelect"
    @send-to-repeater="handleSendToRepeater"
  />
</template>

<script setup lang="ts">
import RequestListContainer from '@/components/request-list/RequestListContainer.vue'
// ...
</script>
```

#### 2. 使用组合式函数
```typescript
import { useRequestSelection } from '@/composables/useRequestSelection'
import { useRequestFiltering } from '@/composables/useRequestFiltering'

const { selectedIds, toggleSelection } = useRequestSelection(requests)
const { filters, sortedAndFilteredRequests } = useRequestFiltering(requests)
```

#### 3. 使用工具函数
```typescript
import { formatRequestUrl, generateCurlCommand } from '@/utils/request-utils'
import { base64DecodeUTF8 } from '@/utils/encoding'

const url = formatRequestUrl(request, 60)
const curlCmd = generateCurlCommand(request)
const decoded = base64DecodeUTF8(encodedData)
```

#### 4. 使用状态管理
```typescript
import { useRequestsStore } from '@/stores/useRequestsStore'
import { useUIStore } from '@/stores/useUIStore'

const requestsStore = useRequestsStore()
const uiStore = useUIStore()

// 加载请求
await requestsStore.loadRequests()

// 选择请求
requestsStore.selectRequest(requestId)

// 显示通知
uiStore.showSuccess('操作成功', '请求已发送到重放器')
```

### 如何添加新功能

#### 1. 添加新的工具函数
在 `utils/` 目录下创建相应的工具文件，遵循现有的模式。

#### 2. 添加新的组合式函数
在 `composables/` 目录下创建新的组合式函数，确保返回的状态和方法清晰。

#### 3. 添加新的组件
按照原子化原则，创建职责单一的小型组件。

#### 4. 扩展状态管理
在现有的store中添加新的状态和操作，或创建新的store。

## 最佳实践

### 1. 组件设计原则
- **单一职责**: 每个组件只做一件事
- **可复用**: 设计时考虑复用场景
- **可测试**: 便于编写单元测试
- **低耦合**: 减少组件间的直接依赖

### 2. 状态管理原则
- **最小化状态**: 只存储必要的状态
- **状态归一化**: 避免状态重复
- **操作原子化**: 每个操作做一件事
- **副作用分离**: 将副作用从纯函数中分离

### 3. 工具函数原则
- **纯函数**: 相同输入产生相同输出
- **无副作用**: 不修改外部状态
- **类型安全**: 使用TypeScript类型
- **错误处理**: 优雅处理异常情况

### 4. 性能优化原则
- **按需加载**: 使用动态导入
- **缓存计算**: 使用computed缓存
- **虚拟化**: 大列表使用虚拟滚动
- **防抖节流**: 用户输入使用防抖

## 后续计划

### 短期目标 (1-2周)
1. **测试覆盖**: 为新组件编写单元测试
2. **文档完善**: 补充API文档和使用示例
3. **性能优化**: 分析和优化关键路径

### 中期目标 (1-2月)
1. **更多组件**: 重构其他大型组件
2. **插件系统**: 实现可扩展的插件架构
3. **国际化**: 添加多语言支持

### 长期目标 (3-6月)
1. **微前端**: 考虑微前端架构
2. **可视化编辑**: 拖拽式组件编辑器
3. **云端配置**: 支持云端配置同步

## 总结

本次重构成功将原来超过1900行的巨大文件拆分为模块化、原子化的组件架构，显著提升了代码的可维护性、可复用性和可测试性。新架构采用了现代化的技术栈和设计模式，为项目的长期发展奠定了坚实的基础。

重构的核心思想是**分离关注点**、**单一职责**和**可复用设计**，这些原则确保了代码的质量和架构的可持续性。