<!--
  请求列表过滤器组件
  提供搜索和过滤功能
-->
<template>
  <div class="bg-white border-b border-gray-200">
    <div class="flex items-center gap-2 p-2 flex-wrap">
      <!-- 使用 GSearchInput 替代手动搜索实现 -->
      <GSearchInput
        v-model="searchValue"
        placeholder="过滤URL..."
        size="sm"
        :showSettings="true"
        @search="handleSearch"
        @update:searchOptions="updateSearchOptions"
        class="flex-1 min-w-[180px]"
      />
      
      <GSelect
        :model-value="filters.method"
        :options="methodOptions"
        placeholder="所有方法"
        size="small"
        class="w-28"
        @update:model-value="handleMethodChange"
      />
      
      <GInput
        :model-value="filters.host"
        placeholder="主机名过滤..."
        size="sm"
        class="w-36"
        @update:model-value="handleHostChange"
      />
      
      <GSelect
        :model-value="filters.statusCode"
        :options="statusOptions"
        placeholder="所有状态"
        size="small"
        class="w-32"
        @update:model-value="handleStatusChange"
      />
      
      <GButton 
        variant="secondary"
        size="sm"
        icon-only
        :class="{ '!bg-blue-50 !border-blue-500 !text-blue-600': showAdvanced }"
        @click="toggleAdvanced"
        title="高级过滤"
        aria-label="高级过滤"
      >
        <template #icon>
          <RiFilterLine size="14" />
        </template>
      </GButton>

      <GButton
        variant="icon"
        size="sm"
        icon-only
        @click="resetFilters"
        title="重置过滤器"
        aria-label="重置过滤器"
      >
        <template #icon>
          <RiRefreshLine size="14" />
        </template>
      </GButton>
    </div>
    
    <!-- 高级过滤面板 -->
    <div v-if="showAdvanced" class="p-3 bg-gray-50 border-t border-gray-200">
      <div class="flex items-center gap-3 mb-2">
        <label class="min-w-[80px] text-sm text-gray-700 font-medium">内容类型:</label>
        <GInput
          :model-value="filters.contentType"
          placeholder="如: application/json"
          class="flex-1"
          @update:model-value="handleContentTypeChange"
        />
      </div>
      
      <div class="flex items-center gap-3 mb-2">
        <label class="min-w-[80px] text-sm text-gray-700 font-medium">时间范围:</label>
        <!-- GInput 的 type 联合未包含 datetime-local，直接使用原生 input 保留日期时间选择能力 -->
        <input
          :value="timeRangeStart"
          type="datetime-local"
          class="flex-1 px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          @input="handleTimeRangeStartChange(($event.target as HTMLInputElement).value)"
        />
        <span class="text-sm text-gray-500">到</span>
        <input
          :value="timeRangeEnd"
          type="datetime-local"
          class="flex-1 px-3 py-1.5 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          @input="handleTimeRangeEndChange(($event.target as HTMLInputElement).value)"
        />
      </div>
      
      <div class="flex items-center gap-3">
        <label class="min-w-[80px] text-sm text-gray-700 font-medium">大小范围:</label>
        <GNumberInput
          :model-value="sizeRangeMin"
          placeholder="最小 (字节)"
          :min="0"
          class="flex-1"
          @update:model-value="handleSizeRangeMinChange"
        />
        <span class="text-sm text-gray-500">到</span>
        <GNumberInput
          :model-value="sizeRangeMax"
          placeholder="最大 (字节)"
          :min="0"
          class="flex-1"
          @update:model-value="handleSizeRangeMaxChange"
        />
      </div>
    </div>
    
    <!-- 过滤状态显示 -->
    <div v-if="hasActiveFilters" class="flex items-center justify-between px-2 py-1 bg-gray-50 border-t border-gray-200 text-xs">
      <span class="text-gray-600 font-medium">{{ filteredCount }} / {{ totalCount }} 项</span>
      <div class="flex gap-1.5 flex-wrap">
        <span v-if="filters.search" class="flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 text-blue-600 rounded text-xs">
          搜索: {{ filters.search }}
          <GButton variant="icon" size="xs" icon-only title="清除搜索过滤" aria-label="清除搜索过滤" @click="clearFilter('search')">
            <template #icon><RiCloseLine size="12" /></template>
          </GButton>
        </span>
        <span v-if="filters.method" class="flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 text-blue-600 rounded text-xs">
          方法: {{ filters.method }}
          <GButton variant="icon" size="xs" icon-only title="清除方法过滤" aria-label="清除方法过滤" @click="clearFilter('method')">
            <template #icon><RiCloseLine size="12" /></template>
          </GButton>
        </span>
        <span v-if="filters.host" class="flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 text-blue-600 rounded text-xs">
          主机: {{ filters.host }}
          <GButton variant="icon" size="xs" icon-only title="清除主机过滤" aria-label="清除主机过滤" @click="clearFilter('host')">
            <template #icon><RiCloseLine size="12" /></template>
          </GButton>
        </span>
        <span v-if="filters.statusCode" class="flex items-center gap-1 px-1.5 py-0.5 bg-blue-100 text-blue-600 rounded text-xs">
          状态: {{ filters.statusCode }}
          <GButton variant="icon" size="xs" icon-only title="清除状态过滤" aria-label="清除状态过滤" @click="clearFilter('statusCode')">
            <template #icon><RiCloseLine size="12" /></template>
          </GButton>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { RiCloseLine, RiFilterLine, RiRefreshLine } from '@remixicon/vue'
import type { FilterConfig } from '../../composables/useRequestFiltering'
import GButton from '../ui/basic/GButton.vue'
import GInput from '../ui/basic/GInput.vue'
import GNumberInput from '../ui/basic/GNumberInput.vue'
import GSelect from '../ui/basic/GSelect.vue'
import GSearchInput from '../ui/form/GSearchInput.vue'

// 选项数据定义
const methodOptions = [
  { label: '所有方法', value: '' },
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'PUT', value: 'PUT' },
  { label: 'DELETE', value: 'DELETE' },
  { label: 'PATCH', value: 'PATCH' },
  { label: 'HEAD', value: 'HEAD' },
  { label: 'OPTIONS', value: 'OPTIONS' }
]

const statusOptions = [
  { label: '所有状态', value: '' },
  { label: '2xx 成功', value: '200-299' },
  { label: '3xx 重定向', value: '300-399' },
  { label: '4xx 客户端错误', value: '400-499' },
  { label: '5xx 服务器错误', value: '500-599' },
  { label: '200 OK', value: '200' },
  { label: '404 Not Found', value: '404' },
  { label: '500 Internal Server Error', value: '500' }
]

interface Props {
  filters: FilterConfig
  filteredCount: number
  totalCount: number
}

interface Emits {
  (e: 'update:filters', filters: Partial<FilterConfig>): void
  (e: 'reset-filters'): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const showAdvanced = ref(false)
const searchValue = ref(props.filters.search || '')

// 搜索选项 - 与GSearchInput兼容
const searchOptions = ref({
  regex: false,
  caseSensitive: false,
  wholeWord: false
})

// 时间范围的辅助状态
const timeRangeStart = computed({
  get: () => props.filters.timeRange?.start?.toISOString().slice(0, 16) || '',
  set: (value: string) => {
    const date = value ? new Date(value) : undefined
    emit('update:filters', {
      timeRange: {
        ...props.filters.timeRange,
        start: date
      }
    })
  }
})

const timeRangeEnd = computed({
  get: () => props.filters.timeRange?.end?.toISOString().slice(0, 16) || '',
  set: (value: string) => {
    const date = value ? new Date(value) : undefined
    emit('update:filters', {
      timeRange: {
        ...props.filters.timeRange,
        end: date
      }
    })
  }
})

// 大小范围的辅助状态
const sizeRangeMin = computed({
  get: () => props.filters.sizeRange?.min?.toString() || '',
  set: (value: string) => {
    const num = value ? parseInt(value) : undefined
    emit('update:filters', {
      sizeRange: {
        ...props.filters.sizeRange,
        min: num
      }
    })
  }
})

const sizeRangeMax = computed({
  get: () => props.filters.sizeRange?.max?.toString() || '',
  set: (value: string) => {
    const num = value ? parseInt(value) : undefined
    emit('update:filters', {
      sizeRange: {
        ...props.filters.sizeRange,
        max: num
      }
    })
  }
})

// 检查是否有活跃的过滤器
const hasActiveFilters = computed(() => {
  return props.filters.search || 
         props.filters.method || 
         props.filters.host || 
         props.filters.statusCode ||
         props.filters.contentType ||
         props.filters.timeRange?.start ||
         props.filters.timeRange?.end ||
         props.filters.sizeRange?.min ||
         props.filters.sizeRange?.max
})

// GSearchInput 事件处理器
const handleSearch = (query: string, options: typeof searchOptions.value) => {
  searchValue.value = query
  searchOptions.value = { ...options }
  emit('update:filters', { search: query })
}

const updateSearchOptions = (options: typeof searchOptions.value) => {
  searchOptions.value = { ...options }
  // 当选项变化时重新搜索
  if (searchValue.value) {
    emit('update:filters', { search: searchValue.value })
  }
}

// 其他过滤器事件处理器
const handleMethodChange = (value: string | number) => {
  emit('update:filters', { method: value as string })
}

const handleHostChange = (value: string) => {
  emit('update:filters', { host: value })
}

const handleStatusChange = (value: string | number) => {
  emit('update:filters', { statusCode: value as string })
}

const handleContentTypeChange = (value: string) => {
  emit('update:filters', { contentType: value })
}

const handleTimeRangeStartChange = (value: string) => {
  timeRangeStart.value = value
}

const handleTimeRangeEndChange = (value: string) => {
  timeRangeEnd.value = value
}

const handleSizeRangeMinChange = (value: number | undefined) => {
  sizeRangeMin.value = value?.toString() || ''
}

const handleSizeRangeMaxChange = (value: number | undefined) => {
  sizeRangeMax.value = value?.toString() || ''
}

// 监听 props.filters.search 变化，同步到 searchValue
watch(() => props.filters.search, (newValue) => {
  if (newValue !== searchValue.value) {
    searchValue.value = newValue || ''
  }
})

const clearFilter = (filterName: keyof FilterConfig) => {
  emit('update:filters', { [filterName]: '' })
}

const resetFilters = () => {
  emit('reset-filters')
}

const toggleAdvanced = () => {
  showAdvanced.value = !showAdvanced.value
}
</script>

<style scoped>
/* TailwindCSS处理了大部分样式，只保留必要的自定义样式 */
</style>