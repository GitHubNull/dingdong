<template>
  <div
    class="p-4 bg-white border border-gray-200 rounded-lg shadow-sm"
    :class="{ 'filter-compact': compact }"
  >
    <!-- 基础搜索控制 -->
    <div class="flex items-center gap-3 mb-4">
      <GInput
        v-model="localFilters.search"
        :placeholder="config.searchPlaceholder || t('common.filter.searchPlaceholder')"
        prefix-icon="search"
        size="sm"
        @input="emitChange"
        class="flex-1 min-w-[200px]"
      />

      <!-- HTTP方法过滤器 -->
      <GMultiSelect
        v-if="config.showMethodFilter"
        :model-value="localFilters.method"
        :options="methodOptions"
        :placeholder="t('common.filter.allMethods')"
        size="small"
        class="min-w-[120px]"
        @update:model-value="updateMethod"
      />
    </div>
    
    <!-- 高级过滤器 -->
    <div v-if="config.showAdvancedFilters" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
      <!-- 主机名过滤 -->
      <GInput
        v-if="config.showHostFilter"
        v-model="localFilters.host"
        :placeholder="config.hostPlaceholder || t('common.filter.hostPlaceholder')"
        size="sm"
        @input="emitChange"
        class="flex-1"
      />

      <!-- 状态码过滤 -->
      <GInput
        v-if="config.showStatusCodeFilter"
        v-model="localFilters.statusCode"
        :placeholder="config.statusCodePlaceholder || t('common.filter.statusPlaceholder')"
        size="sm"
        @input="emitChange"
        class="flex-1"
      />

      <!-- 成功/失败过滤 -->
      <GSelect
        v-if="config.showSuccessFilter"
        v-model="localFilters.success"
        :options="successOptions"
        size="small"
        @change="emitChange"
        class="flex-1"
      />

      <!-- 时间范围过滤 -->
      <GSelect
        v-if="config.showTimeRangeFilter"
        v-model="localFilters.timeRange"
        :options="timeRangeOptions"
        size="small"
        @change="emitChange"
        class="flex-1"
      />

      <!-- 内容类型过滤 -->
      <GSelect
        v-if="config.showContentTypeFilter"
        v-model="localFilters.contentType"
        :options="contentTypeOptions"
        size="small"
        @change="emitChange"
        class="flex-1"
      />
      
      <!-- 请求大小过滤 -->
      <div v-if="config.showSizeFilter" class="flex items-center gap-2 col-span-full">
        <GNumberInput
          :model-value="localFilters.minSize ?? undefined"
          :placeholder="t('common.filter.min')"
          size="small"
          @update:model-value="localFilters.minSize = $event ?? null"
          @input="emitChange"
          class="flex-1"
        />
        <span class="text-gray-500">-</span>
        <GNumberInput
          :model-value="localFilters.maxSize ?? undefined"
          :placeholder="t('common.filter.max')"
          size="small"
          @update:model-value="localFilters.maxSize = $event ?? null"
          @input="emitChange"
          class="flex-1"
        />
        <span class="text-gray-500 text-sm">KB</span>
      </div>
    </div>
    
    <!-- 快速过滤按钮 -->
    <div v-if="config.showQuickFilters" class="flex flex-wrap gap-2 mb-4">
      <GButton 
        v-for="filter in config.quickFilters" 
        :key="filter.key"
        :variant="activeQuickFilter === filter.key ? 'primary' : 'secondary'"
        size="sm"
        @click="applyQuickFilter(filter)"
      >
        <component :is="resolveFilterIcon(filter.icon)" size="14" class="mr-1" />
        {{ filter.label }}
      </GButton>
    </div>
    
    <!-- 清空过滤器 -->
    <div v-if="hasActiveFilters" class="flex justify-end">
      <GButton variant="secondary" size="sm" @click="clearFilters">
        <DdFormatClear size="14" class="mr-1" />
        {{ t('common.filter.clear') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, reactive, computed, watch } from 'vue'
import type { Component } from 'vue'
import { DdCode, DdFilter, DdFormatClear, DdImage, DdSearch, DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GMultiSelect from '@/components/common/ui/GMultiSelect.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'

// 过滤器配置接口
interface FilterConfig {
  searchPlaceholder?: string
  showMethodFilter?: boolean
  showAdvancedFilters?: boolean
  showHostFilter?: boolean
  showStatusCodeFilter?: boolean
  showSuccessFilter?: boolean
  showTimeRangeFilter?: boolean
  showContentTypeFilter?: boolean
  showSizeFilter?: boolean
  showQuickFilters?: boolean
  hostPlaceholder?: string
  statusCodePlaceholder?: string
  quickFilters?: QuickFilter[]
}

interface QuickFilter {
  key: string
  label: string
  icon: string
  filters: Record<string, any>
}

// Props
const { t } = useI18n()

const props = withDefaults(defineProps<{
  config: FilterConfig
  modelValue?: Record<string, any>
  compact?: boolean
}>(), {
  modelValue: () => ({}),
  compact: false
})

// Emits
const emit = defineEmits<{
  'update:modelValue': [filters: Record<string, any>]
  filterChange: [filters: Record<string, any>]
}>()

function normalizeMethod(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(item => String(item ?? '')).filter(Boolean)
  if (typeof value === 'string' && value) return [value]
  return []
}

// 响应式数据
const localFilters = reactive({
  search: '',
  host: '',
  statusCode: '',
  success: '',
  timeRange: '',
  contentType: '',
  minSize: null as number | null,
  maxSize: null as number | null,
  ...props.modelValue,
  method: normalizeMethod(props.modelValue?.method)
})

const activeQuickFilter = ref<string | null>(null)

// 快速过滤图标名映射（未知名称回退为通用过滤图标）
const quickFilterIconMap: Record<string, Component> = {
  search: DdSearch,
  image: DdImage,
  json: DdCode,
  code: DdCode,
  error: DdWarning,
  warning: DdWarning
}

const resolveFilterIcon = (name: string): Component => {
  const key = name.toLowerCase()
  return quickFilterIconMap[key] ?? DdFilter
}

// 选项数组
const methodOptions = computed(() =>
  ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({
    label: value, value
  }))
)

const successOptions = computed(() => [
  { label: t('common.filter.allStatus'), value: '' },
  { label: t('common.filter.success'), value: 'success' },
  { label: t('common.filter.failed'), value: 'failed' }
])

const timeRangeOptions = computed(() => [
  { label: t('common.filter.allTime'), value: '' },
  { label: t('common.filter.time1h'), value: '1h' },
  { label: t('common.filter.time24h'), value: '24h' },
  { label: t('common.filter.time7d'), value: '7d' }
])

const contentTypeOptions = computed(() => [
  { label: t('common.filter.allTypes'), value: '' },
  { label: 'JSON', value: 'json' },
  { label: 'HTML', value: 'html' },
  { label: 'XML', value: 'xml' },
  { label: t('common.filter.typeImage'), value: 'image' },
  { label: t('common.filter.typeText'), value: 'text' }
])

// 计算属性
const hasActiveFilters = computed(() => {
  return Object.values(localFilters).some(value => {
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'string') return value !== ''
    if (typeof value === 'number') return value !== null
    return false
  })
})

// 方法
const emitChange = () => {
  const filters = { ...localFilters, method: [...localFilters.method] }
  emit('update:modelValue', filters)
  emit('filterChange', filters)
}

const updateMethod = (value: string[]) => {
  localFilters.method = value
  emitChange()
}

const applyQuickFilter = (filter: QuickFilter) => {
  if (activeQuickFilter.value === filter.key) {
    // 如果已经是激活状态，则清空
    clearFilters()
    activeQuickFilter.value = null
  } else {
    // 应用快速过滤器
    Object.assign(localFilters, filter.filters)
    activeQuickFilter.value = filter.key
    emitChange()
  }
}

const clearFilters = () => {
  const filters = localFilters as unknown as Record<string, unknown>
  Object.keys(filters).forEach(key => {
    const value = filters[key]
    if (Array.isArray(value)) {
      filters[key] = []
    } else if (typeof value === 'string') {
      filters[key] = ''
    } else if (typeof value === 'number') {
      filters[key] = null
    }
  })
  activeQuickFilter.value = null
  emitChange()
}

// 监听外部变化
watch(() => props.modelValue, (newValue) => {
  const next = { ...newValue }
  if ('method' in next) next.method = normalizeMethod(next.method)
  Object.assign(localFilters, next)
}, { deep: true })
</script>

<style scoped>
.filter-compact {
  @apply p-2 rounded-none border-0 border-b border-gray-200 shadow-none;
}

.filter-compact :deep(.mb-4) {
  margin-bottom: 0.5rem;
}

.filter-compact > :last-child {
  margin-bottom: 0;
}
</style>
