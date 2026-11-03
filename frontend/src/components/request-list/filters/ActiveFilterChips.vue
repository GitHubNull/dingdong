<script lang="ts">
import type { FilterConfig } from '@/composables/requestFilterTypes'
import { createDefaultFilterConfig, hasActiveAdvancedFilter, normalizeFilterConfig, projectEffectiveFilterConfig, type FilterConfigInput } from './filterFormUtils'

export interface ActiveFilterChip {
  key: keyof FilterConfig
  label: string
}

const triStateLabels = { any: '不限', yes: '是', no: '否' }
const responseLabels = { any: '不限', present: '有响应', missing: '无响应' }
const sourceLabels: Partial<Record<FilterConfig['source'], string>> = { proxy: '代理', replay: '重放', plugin: '插件' }
const fieldLabels = {
  url: 'URL', requestHeaders: '请求头', responseHeaders: '响应头',
  requestBody: '请求正文', responseBody: '响应正文', note: '备注'
}

function formatTime(value?: Date): string {
  return value && !Number.isNaN(value.getTime()) ? value.toLocaleString('zh-CN', { hour12: false }) : '不限'
}

function formatSourceChip(filters: FilterConfig): string {
  const name = filters.pluginName.trim()
  const suffix = filters.source === 'plugin' && name ? `（${name}）` : ''
  return `来源：${sourceLabels[filters.source] ?? filters.source}${suffix}`
}

export function getActiveFilterChips(filters: FilterConfig): ActiveFilterChip[] {
  filters = projectEffectiveFilterConfig(filters)
  const chips: ActiveFilterChip[] = []
  const add = (active: boolean, key: keyof FilterConfig, label: string) => {
    if (active) chips.push({ key, label })
  }
  add(!!filters.search.trim(), 'search', `快速搜索：${filters.search}`)
  add(!!filters.method, 'method', `方法：${filters.method}`)
  add(!!filters.source, 'source', formatSourceChip(filters))
  add(!!filters.host.trim(), 'host', `主机：${filters.host}`)
  add(!!filters.statusCode, 'statusCode', `状态码分组：${filters.statusCode}`)
  add(!!filters.contentType.trim(), 'contentType', `Content-Type：${filters.contentType}`)
  add(!!filters.timeRange?.start || !!filters.timeRange?.end, 'timeRange',
    `时间：${formatTime(filters.timeRange?.start)} 至 ${formatTime(filters.timeRange?.end)}`)
  add(filters.sizeRange?.min !== undefined || filters.sizeRange?.max !== undefined, 'sizeRange',
    `大小：${filters.sizeRange?.min ?? 0} 至 ${filters.sizeRange?.max ?? '∞'} 字节`)
  add(filters.response !== 'any', 'response', `响应：${responseLabels[filters.response]}`)
  add(filters.parameterized !== 'any', 'parameterized', `包含参数：${triStateLabels[filters.parameterized]}`)
  add(filters.urlParams !== 'any', 'urlParams', `URL 参数：${triStateLabels[filters.urlParams]}`)
  add(filters.bodyParams !== 'any', 'bodyParams', `Body 参数：${triStateLabels[filters.bodyParams]}`)
  add(filters.mimeTypes.length > 0, 'mimeTypes', `MIME 类别：${filters.mimeTypes.join('/')}`)
  add(!!filters.customMime.trim(), 'customMime', `MIME 包含：${filters.customMime}`)
  add(filters.mimeSource !== 'either', 'mimeSource', `MIME 来源：${filters.mimeSource === 'request' ? '仅请求' : '仅响应'}`)
  add(!!filters.statusExpression.trim(), 'statusExpression', `状态码：${filters.statusExpression}`)
  add(filters.extensionShow.length > 0, 'extensionShow', `显示扩展名：${filters.extensionShow.join(', ')}`)
  add(filters.extensionHide.length > 0, 'extensionHide', `隐藏扩展名：${filters.extensionHide.join(', ')}`)
  add(filters.noteCondition !== 'any', 'noteCondition',
    `备注：${filters.noteCondition === 'with' ? '有备注' : '无备注'}`)
  add(!!filters.noteSearch.trim(), 'noteSearch', `备注包含：${filters.noteSearch}`)
  add(filters.colors.length > 0, 'colors', `颜色：${filters.colors.join(', ')}`)
  add(!!filters.listenerPorts.trim(), 'listenerPorts', `监听端口：${filters.listenerPorts}`)
  add(filters.inScopeOnly, 'inScopeOnly', '仅 Target Scope 内')
  if (hasActiveAdvancedFilter(filters)) {
    const search = filters.advancedSearch
    const fields = Object.entries(search.fields).filter(([, enabled]) => enabled)
      .map(([key]) => fieldLabels[key as keyof typeof fieldLabels]).join('/')
    const options = [search.regex && '正则', search.caseSensitive && '区分大小写',
      search.wholeWord && '全词', search.negative && '排除'].filter(Boolean).join('、')
    add(true, 'advancedSearch', `高级搜索：${search.term || '（空）'}${options ? `（${options}）` : ''} · ${fields || '无字段'}`)
  }
  add(filters.script.enabled, 'script', `Go 脚本：已启用（${filters.script.source.length} 字符）`)
  return chips
}

export function clearActiveFilter(filters: FilterConfig, key: keyof FilterConfig): FilterConfig {
  const defaults = createDefaultFilterConfig()
  const patch = { [key]: defaults[key] } as FilterConfigInput
  return normalizeFilterConfig({ ...filters, ...patch })
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import { RiCloseLine, RiFilterLine } from '@remixicon/vue'

const props = defineProps<{ filters: FilterConfig }>()
const emit = defineEmits<{
  'update:filters': [filters: FilterConfig]
  'clear-all': []
}>()
const chips = computed(() => getActiveFilterChips(props.filters))
function clearAll() {
  emit('update:filters', createDefaultFilterConfig())
  emit('clear-all')
}
</script>

<template>
  <div class="active-filters" aria-label="已激活过滤条件">
    <div class="active-title"><RiFilterLine size="14" /><span>已激活过滤</span></div>
    <span v-if="chips.length === 0" class="no-filters">未设置过滤条件</span>
    <div v-else class="chip-list">
      <span v-for="chip in chips" :key="chip.key" class="filter-chip" :title="chip.label">
        <span>{{ chip.label }}</span>
        <button type="button" :aria-label="`清除${chip.label}`" @click="emit('update:filters', clearActiveFilter(filters, chip.key))">
          <RiCloseLine size="12" />
        </button>
      </span>
      <GButton variant="icon" size="xs" @click="clearAll">全部清除</GButton>
    </div>
  </div>
</template>

<style scoped>
.active-filters { @apply flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2; }
.active-title { @apply flex items-center gap-1 text-xs font-medium text-gray-600; }
.no-filters { @apply text-xs text-gray-400; }
.chip-list { @apply flex min-w-0 flex-1 flex-wrap items-center gap-1.5; }
.filter-chip { @apply flex max-w-full items-center gap-1 rounded-full bg-blue-100 py-0.5 pl-2 pr-1 text-xs text-blue-700; }
.filter-chip > span { @apply max-w-xs truncate; }
.filter-chip button { @apply flex h-4 w-4 items-center justify-center rounded-full border-0 bg-transparent p-0 text-blue-500 hover:bg-blue-200 hover:text-blue-800; }
</style>
