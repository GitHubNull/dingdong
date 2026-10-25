# 前端开发指南 - Claude Code 专用

> **历史资料（2026-10-26 归档）**：本文件描述迁移前的 Wails/Go/Electron 方案，仅用于行为与需求参考。
> 当前目标实现是 **Tauri v2 + Rust**；执行以仓库根 `AGENTS.md` 与 `docs/rust-tauri-migration.md` 为准。
> 旧 Go/Wails 代码已冻结，禁止依据本文继续开发或新增功能。



## 🚀 快速开始

### 环境设置
```bash
# 检查Node.js版本
node --version  # 需要 18.0+
yarn --version  # 需要 1.22+

# 安装依赖
cd frontend
yarn install

# 启动开发服务器
yarn dev

# 在另一个终端启动Electron
yarn electron
```

### 开发命令
```bash
# 开发模式 (热重载)
yarn dev                    # 启动Vite开发服务器
yarn electron              # 启动Electron应用

# 测试
yarn test                   # 运行单元测试
yarn test:watch            # 监视模式运行测试
yarn test:coverage         # 生成测试覆盖率报告
yarn e2e                    # 运行E2E测试

# 代码质量
yarn lint                   # ESLint检查
yarn lint:fix              # 自动修复lint问题
yarn type-check            # TypeScript类型检查
yarn format                # Prettier格式化

# 构建
yarn build                  # 构建生产版本
yarn build:electron        # 构建Electron应用
yarn dist                   # 打包分发版本
```

## 📁 代码结构指南

### 目录组织
```
src/
├── main/                   # Electron主进程
│   ├── index.ts           # 主进程入口
│   ├── window.ts          # 窗口管理
│   ├── ipc.ts            # IPC通信
│   └── menu.ts           # 菜单配置
├── renderer/              # Vue渲染进程
│   ├── main.ts           # Vue应用入口
│   ├── App.vue           # 根组件
│   ├── components/       # 通用组件
│   ├── views/            # 页面组件
│   ├── stores/           # Pinia状态管理
│   ├── services/         # API服务
│   ├── types/            # TypeScript类型
│   └── utils/            # 工具函数
└── shared/               # 共享代码
    ├── types.ts          # 共享类型定义
    └── constants.ts      # 常量定义
```

### 组件开发顺序
1. **基础组件** (`components/common/`) - UI基础
2. **布局组件** (`components/layout/`) - 页面框架
3. **功能组件** (`components/feature/`) - 业务逻辑
4. **页面组件** (`views/`) - 完整页面
5. **状态管理** (`stores/`) - 数据流
6. **服务层** (`services/`) - API集成

## 🔧 代码规范

### Vue组件规范
```vue
<!-- 推荐的组件结构 -->
<template>
  <div class="request-table">
    <DataTable
      :value="requests"
      :selection.sync="selectedRequest"
      selection-mode="single"
      @row-select="onRequestSelect"
    >
      <Column field="method" header="方法" />
      <Column field="url" header="URL" />
      <Column field="statusCode" header="状态码" />
    </DataTable>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { CustomDataTable, CustomColumn } from '@/components/ui'
import type { RequestRecord } from '@/types'

// Props定义
interface Props {
  requests: RequestRecord[]
  selectedId?: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedId: ''
})

// Emits定义
interface Emits {
  requestSelect: [request: RequestRecord]
}

const emit = defineEmits<Emits>()

// 响应式数据
const selectedRequest = ref<RequestRecord | null>(null)

// 计算属性
const filteredRequests = computed(() => {
  return props.requests.filter(req => req.method !== 'OPTIONS')
})

// 方法
const onRequestSelect = (event: { data: RequestRecord }) => {
  emit('requestSelect', event.data)
}
</script>

<style scoped lang="scss">
.request-table {
  height: 100%;
  
  :deep(.p-datatable) {
    .p-datatable-tbody > tr {
      cursor: pointer;
      
      &:hover {
        background-color: var(--surface-hover);
      }
    }
  }
}
</style>
```

### TypeScript类型规范
```typescript
// types/api.ts
export interface RequestRecord {
  id: string
  timestamp: Date
  method: string
  url: string
  headers: Record<string, string>
  body?: string
  responseCode?: number
  responseHeaders?: Record<string, string>
  responseBody?: string
  duration?: number
  size?: number
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  error?: string
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

// 状态管理类型
export interface AppState {
  isProxyRunning: boolean
  proxyConfig: ProxyConfig
  theme: 'light' | 'dark'
  language: 'zh' | 'en'
}

export interface RequestState {
  requests: RequestRecord[]
  selectedRequest: RequestRecord | null
  filters: FilterConfig
  searchQuery: string
  isLoading: boolean
}
```

### Pinia状态管理规范
```typescript
// stores/request.ts
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { RequestRecord, FilterConfig } from '@/types'
import { requestApi } from '@/services/api'

export const useRequestStore = defineStore('request', () => {
  // 状态
  const requests = ref<RequestRecord[]>([])
  const selectedRequest = ref<RequestRecord | null>(null)
  const filters = ref<FilterConfig>({
    methods: [],
    statusCodes: [],
    urlPattern: ''
  })
  const isLoading = ref(false)

  // 计算属性
  const filteredRequests = computed(() => {
    return requests.value.filter(req => {
      if (filters.value.methods.length > 0 && !filters.value.methods.includes(req.method)) {
        return false
      }
      if (filters.value.urlPattern && !req.url.includes(filters.value.urlPattern)) {
        return false
      }
      return true
    })
  })

  const totalRequests = computed(() => requests.value.length)

  // 操作
  const loadRequests = async () => {
    isLoading.value = true
    try {
      const response = await requestApi.getRequests()
      requests.value = response.data
    } catch (error) {
      console.error('加载请求失败:', error)
    } finally {
      isLoading.value = false
    }
  }

  const selectRequest = (request: RequestRecord) => {
    selectedRequest.value = request
  }

  const updateFilters = (newFilters: Partial<FilterConfig>) => {
    filters.value = { ...filters.value, ...newFilters }
  }

  const clearRequests = () => {
    requests.value = []
    selectedRequest.value = null
  }

  return {
    // 状态
    requests,
    selectedRequest,
    filters,
    isLoading,
    // 计算属性
    filteredRequests,
    totalRequests,
    // 操作
    loadRequests,
    selectRequest,
    updateFilters,
    clearRequests
  }
})
```

### API服务规范
```typescript
// services/api.ts
import axios, { type AxiosResponse } from 'axios'
import type { RequestRecord, ApiResponse } from '@/types'

// 创建axios实例
const api = axios.create({
  baseURL: 'http://localhost:8888/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
})

// 请求拦截器
api.interceptors.request.use(
  (config) => {
    // 添加认证token等
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

// 响应拦截器
api.interceptors.response.use(
  (response: AxiosResponse<ApiResponse<any>>) => {
    if (!response.data.success) {
      throw new Error(response.data.error || '请求失败')
    }
    return response
  },
  (error) => {
    console.error('API请求错误:', error)
    return Promise.reject(error)
  }
)

// API方法
export const requestApi = {
  async getRequests(): Promise<ApiResponse<RequestRecord[]>> {
    const response = await api.get<ApiResponse<RequestRecord[]>>('/requests')
    return response.data
  },

  async getRequest(id: string): Promise<ApiResponse<RequestRecord>> {
    const response = await api.get<ApiResponse<RequestRecord>>(`/requests/${id}`)
    return response.data
  },

  async replayRequest(id: string, options?: any): Promise<ApiResponse<any>> {
    const response = await api.post<ApiResponse<any>>(`/requests/${id}/replay`, options)
    return response.data
  }
}

export const proxyApi = {
  async getStatus(): Promise<ApiResponse<{ isRunning: boolean; port: number }>> {
    const response = await api.get<ApiResponse<{ isRunning: boolean; port: number }>>('/proxy/status')
    return response.data
  },

  async start(config: any): Promise<ApiResponse<void>> {
    const response = await api.post<ApiResponse<void>>('/proxy/start', config)
    return response.data
  },

  async stop(): Promise<ApiResponse<void>> {
    const response = await api.post<ApiResponse<void>>('/proxy/stop')
    return response.data
  }
}
```

## 🎨 UI/UX 开发指南

### 自定义UI组件使用
```vue
<template>
  <!-- 自定义数据表格组件 -->
  <CustomDataTable
    :value="requests"
    :paginator="true"
    :rows="50"
    :loading="isLoading"
    selection-mode="single"
    v-model:selection="selectedRequest"
    responsive-layout="scroll"
  >
    <CustomColumn field="method" header="方法" :sortable="true">
      <template #body="{ data }">
        <CustomTag :value="data.method" :severity="getMethodSeverity(data.method)" />
      </template>
    </CustomColumn>
  </CustomDataTable>

  <!-- 自定义对话框组件 -->
  <CustomDialog
    v-model:visible="showDialog"
    header="请求详情"
    :modal="true"
    :style="{ width: '80vw' }"
    :maximizable="true"
  >
    <RequestDetail :request="selectedRequest" />
  </CustomDialog>

  <!-- 自定义工具栏组件 -->
  <CustomToolbar>
    <template #start>
      <CustomButton label="开始代理" icon="play" @click="startProxy" />
      <CustomButton label="停止代理" icon="stop" @click="stopProxy" />
    </template>
    <template #end>
      <CustomButton label="清空" icon="trash" @click="clearRequests" />
    </template>
  </CustomToolbar>
</template>
```

### 主题和样式
```scss
// assets/theme.scss
:root {
  // 自定义CSS变量
  --primary-color: #3B82F6;
  --surface-card: #ffffff;
  --text-color: #495057;
  --border-radius: 6px;
}

[data-theme="dark"] {
  --primary-color: #60A5FA;
  --surface-card: #1e293b;
  --text-color: #f8fafc;
}

// 全局样式
.app-container {
  height: 100vh;
  display: flex;
  flex-direction: column;
}

.content-area {
  flex: 1;
  overflow: hidden;
}

// 组件样式
.request-table {
  :deep(.p-datatable) {
    .p-datatable-header {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--surface-border);
    }
    
    .p-datatable-tbody > tr {
      transition: background-color 0.2s;
      
      &:hover {
        background-color: var(--surface-hover);
      }
      
      &.p-highlight {
        background-color: var(--primary-100);
        color: var(--primary-color-text);
      }
    }
  }
}
```

## 🧪 测试指南

### 单元测试
```typescript
// tests/components/RequestTable.test.ts
import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import RequestTable from '@/components/RequestTable.vue'
import type { RequestRecord } from '@/types'

const mockRequests: RequestRecord[] = [
  {
    id: '1',
    method: 'GET',
    url: 'https://api.example.com/users',
    timestamp: new Date(),
    headers: {}
  }
]

describe('RequestTable', () => {
  it('正确渲染请求列表', () => {
    const wrapper = mount(RequestTable, {
      props: {
        requests: mockRequests
      },
      global: {
        plugins: [createTestingPinia()]
      }
    })

    expect(wrapper.find('[data-testid="request-table"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('GET')
    expect(wrapper.text()).toContain('https://api.example.com/users')
  })

  it('选择请求时触发事件', async () => {
    const wrapper = mount(RequestTable, {
      props: {
        requests: mockRequests
      },
      global: {
        plugins: [createTestingPinia()]
      }
    })

    await wrapper.find('[data-testid="request-row"]').trigger('click')
    
    expect(wrapper.emitted('requestSelect')).toBeTruthy()
    expect(wrapper.emitted('requestSelect')?.[0]).toEqual([mockRequests[0]])
  })
})
```

### E2E测试
```typescript
// tests/e2e/proxy.spec.ts
import { test, expect } from '@playwright/test'

test.describe('代理功能', () => {
  test('启动和停止代理', async ({ page }) => {
    await page.goto('http://localhost:3000')
    
    // 点击启动代理按钮
    await page.click('[data-testid="start-proxy-btn"]')
    
    // 验证代理状态
    await expect(page.locator('[data-testid="proxy-status"]')).toContainText('运行中')
    
    // 点击停止代理按钮
    await page.click('[data-testid="stop-proxy-btn"]')
    
    // 验证代理状态
    await expect(page.locator('[data-testid="proxy-status"]')).toContainText('已停止')
  })
  
  test('查看请求详情', async ({ page }) => {
    await page.goto('http://localhost:3000')
    
    // 等待请求列表加载
    await page.waitForSelector('[data-testid="request-table"]')
    
    // 点击第一个请求
    await page.click('[data-testid="request-row"]:first-child')
    
    // 验证详情面板显示
    await expect(page.locator('[data-testid="request-detail"]')).toBeVisible()
  })
})
```

## 🐛 调试技巧

### Vue DevTools使用
```typescript
// 在开发模式启用调试
if (import.meta.env.DEV) {
  // 启用Vue DevTools
  window.__VUE_DEVTOOLS_GLOBAL_HOOK__ = window.__VUE_DEVTOOLS_GLOBAL_HOOK__ || {}
}

// 调试状态管理
const store = useRequestStore()
console.log('当前状态:', store.$state)

// 监听状态变化
store.$subscribe((mutation, state) => {
  console.log('状态变更:', mutation.type, state)
})
```

### Electron调试
```typescript
// main进程调试
console.log('主进程日志')

// 渲染进程调试
import { ipcRenderer } from 'electron'

// 发送IPC消息
ipcRenderer.invoke('get-app-version').then(version => {
  console.log('应用版本:', version)
})

// 监听IPC消息
ipcRenderer.on('proxy-status-changed', (event, status) => {
  console.log('代理状态变更:', status)
})
```

### 性能优化技巧
```typescript
// 使用懒加载
const RequestDetail = defineAsyncComponent(() => import('@/components/RequestDetail.vue'))

// 虚拟滚动处理大列表
import { RecycleScroller } from 'vue-virtual-scroller'

// 防抖处理用户输入
import { debounce } from 'lodash-es'

const searchRequest = debounce((query: string) => {
  // 搜索逻辑
}, 300)

// 使用shallowRef优化大对象
import { shallowRef } from 'vue'

const largeDataSet = shallowRef(new Map())
```

## 📚 最佳实践

### 组件设计原则
1. **单一职责** - 每个组件只负责一个功能
2. **可复用性** - 通过props和slots实现组件复用
3. **可测试性** - 避免复杂的内部状态，便于测试
4. **性能考虑** - 合理使用v-memo和defineAsyncComponent

### 状态管理策略
1. **局部状态** - 组件内部状态使用ref/reactive
2. **全局状态** - 跨组件状态使用Pinia
3. **持久化** - 重要状态使用localStorage持久化
4. **缓存策略** - API数据合理缓存，避免重复请求

### 错误处理
```typescript
// 全局错误处理
app.config.errorHandler = (error, vm, info) => {
  console.error('Vue错误:', error, info)
  // 上报错误到监控系统
}

// API错误处理
const handleApiError = (error: any) => {
  if (error.response?.status === 401) {
    // 处理认证错误
    router.push('/login')
  } else if (error.response?.status >= 500) {
    // 处理服务器错误
    showErrorToast('服务器错误，请稍后重试')
  } else {
    // 处理其他错误
    showErrorToast(error.message || '操作失败')
  }
}
```