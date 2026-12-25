<script lang="ts">
import { i18n } from '@/i18n'
import { formatDateTime } from '@/stores/datetimeFormat'
import { countMatchRules } from '@/composables/matchConfigDefaults'
import type { FilterConfig } from '@/composables/requestFilterTypes'
import { createDefaultFilterConfig, hasActiveAdvancedFilter, normalizeFilterConfig, projectEffectiveFilterConfig, type FilterConfigInput } from './filterFormUtils'

export interface ActiveFilterChip {
  key: keyof FilterConfig
  label: string
}

export interface ActiveFilterChipOptions {
  hideSource?: boolean
}

const gt = i18n.global.t

const triStateLabels: Record<string, () => string> = {
  any: () => gt('filter.meta.triAny'), yes: () => gt('filter.meta.triYes'), no: () => gt('filter.meta.triNo')
}
const responseLabels: Record<string, () => string> = {
  any: () => gt('filter.meta.responseAny'),
  present: () => gt('filter.meta.responsePresent'),
  missing: () => gt('filter.meta.responseMissing')
}
const sourceLabels: Partial<Record<FilterConfig['source'], () => string>> = {
  proxy: () => gt('filter.meta.sourceProxy'), replay: () => gt('filter.meta.sourceReplay'), plugin: () => gt('filter.meta.sourcePlugin')
}
const fieldLabelKeys: Record<string, string> = {
  url: 'filter.search.fieldLabels.url', requestHeaders: 'filter.search.fieldLabels.requestHeaders',
  responseHeaders: 'filter.search.fieldLabels.responseHeaders', requestBody: 'filter.search.fieldLabels.requestBody',
  responseBody: 'filter.search.fieldLabels.responseBody', note: 'filter.search.fieldLabels.note'
}

function formatTime(value?: Date): string {
  return value && !Number.isNaN(value.getTime()) ? formatDateTime(value) : gt('filter.meta.triAny')
}

function formatSourceChip(filters: FilterConfig): string {
  const name = filters.pluginName.trim()
  const suffix = filters.source === 'plugin' && name ? gt('filter.chips.pluginSuffix', { name }) : ''
  return gt('filter.chips.source', { value: (sourceLabels[filters.source] ?? (() => filters.source))() + suffix })
}

const statusCodeLabelKeys: Record<string, string> = {
  '200-299': 'filter.meta.status2xx', '300-399': 'filter.meta.status3xx',
  '400-499': 'filter.meta.status4xx', '500-599': 'filter.meta.status5xx'
}

function formatStatusCodeValues(values: string[]): string {
  return values.map(value => statusCodeLabelKeys[value] ? gt(statusCodeLabelKeys[value]) : value).join(', ')
}

export function getActiveFilterChips(filters: FilterConfig, options: ActiveFilterChipOptions = {}): ActiveFilterChip[] {
  filters = projectEffectiveFilterConfig(filters)
  const chips: ActiveFilterChip[] = []
  const add = (active: boolean, key: keyof FilterConfig, label: string) => {
    if (active) chips.push({ key, label })
  }
  add(!!filters.search.trim(), 'search', gt('filter.chips.search', { value: filters.search }))
  add(filters.method.length > 0, 'method', gt('filter.chips.method', { value: filters.method.join(', ') }))
  if (!options.hideSource) add(!!filters.source, 'source', formatSourceChip(filters))
  add(!!filters.host.trim(), 'host', gt('filter.chips.host', { value: filters.host }))
  add(filters.statusCode.length > 0, 'statusCode',
    gt('filter.chips.statusGroup', { value: formatStatusCodeValues(filters.statusCode) }))
  add(!!filters.contentType.trim(), 'contentType', gt('filter.chips.contentType', { value: filters.contentType }))
  add(!!filters.timeRange?.start || !!filters.timeRange?.end, 'timeRange',
    gt('filter.chips.time', { start: formatTime(filters.timeRange?.start), end: formatTime(filters.timeRange?.end) }))
  add(filters.sizeRange?.min !== undefined || filters.sizeRange?.max !== undefined, 'sizeRange',
    gt('filter.chips.size', { min: filters.sizeRange?.min ?? 0, max: filters.sizeRange?.max ?? '∞' }))
  add(filters.response !== 'any', 'response', gt('filter.chips.response', { value: responseLabels[filters.response]() }))
  add(filters.parameterized !== 'any', 'parameterized', gt('filter.chips.parameterized', { value: triStateLabels[filters.parameterized]() }))
  add(filters.urlParams !== 'any', 'urlParams', gt('filter.chips.urlParams', { value: triStateLabels[filters.urlParams]() }))
  add(filters.bodyParams !== 'any', 'bodyParams', gt('filter.chips.bodyParams', { value: triStateLabels[filters.bodyParams]() }))
  add(filters.mimeTypes.length > 0, 'mimeTypes', gt('filter.chips.mimeTypes', { value: filters.mimeTypes.join('/') }))
  add(!!filters.customMime.trim(), 'customMime', gt('filter.chips.customMime', { value: filters.customMime }))
  add(filters.mimeSource !== 'either', 'mimeSource', gt('filter.chips.mimeSource', { value: filters.mimeSource === 'request' ? gt('filter.meta.mimeRequest') : gt('filter.meta.mimeResponse') }))
  add(!!filters.statusExpression.trim(), 'statusExpression', gt('filter.chips.statusExpression', { value: filters.statusExpression }))
  add(filters.extensionShow.length > 0, 'extensionShow', gt('filter.chips.extensionShow', { value: filters.extensionShow.join(', ') }))
  add(filters.extensionHide.length > 0, 'extensionHide', gt('filter.chips.extensionHide', { value: filters.extensionHide.join(', ') }))
  add(filters.noteCondition !== 'any', 'noteCondition',
    gt('filter.chips.noteCondition', { value: filters.noteCondition === 'with' ? gt('filter.meta.noteWith') : gt('filter.meta.noteWithout') }))
  add(!!filters.noteSearch.trim(), 'noteSearch', gt('filter.chips.noteSearch', { value: filters.noteSearch }))
  add(filters.colors.length > 0, 'colors', gt('filter.chips.colors', { value: filters.colors.join(', ') }))
  add(!!filters.listenerPorts.trim(), 'listenerPorts', gt('filter.chips.listenerPorts', { value: filters.listenerPorts }))
  add(filters.inScopeOnly, 'inScopeOnly', gt('filter.chips.inScope'))
  if (hasActiveAdvancedFilter(filters)) {
    const search = filters.advancedSearch
    const fields = Object.entries(search.fields).filter(([, enabled]) => enabled)
      .map(([key]) => gt(fieldLabelKeys[key])).join('/')
    const wrap = String(i18n.global.locale.value) === 'zh-CN' ? (s: string) => `（${s}）` : (s: string) => ` (${s})`
    const options = [search.regex && gt('filter.chips.optRegex'), search.caseSensitive && gt('filter.chips.optCaseSensitive'),
      search.wholeWord && gt('filter.chips.optWholeWord'), search.negative && gt('filter.chips.optNegative')]
      .filter(Boolean).join(String(i18n.global.locale.value) === 'zh-CN' ? '、' : ', ')
    const optionsText = options ? wrap(options) : ''
    add(true, 'advancedSearch', gt('filter.chips.advancedSearch', {
      term: search.term || gt('filter.chips.emptyTerm'),
      options: optionsText,
      fields: fields || gt('filter.chips.noFields')
    }))
  }
  add(filters.match.enabled, 'match', gt('filter.chips.match', {
    mode: filters.match.mode === 'yaml' ? gt('filter.chips.matchYaml') : gt('filter.chips.matchSimple'),
    count: countMatchRules(filters.match)
  }))
  add(filters.script.enabled, 'script', gt('filter.chips.script', { count: filters.script.source.length }))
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
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import { DdClose, DdFilter } from '@/components/ui/icon/ddCompatIcons'
const { t } = useI18n()

const props = withDefaults(defineProps<{ filters: FilterConfig; hideSource?: boolean }>(), { hideSource: false })
const emit = defineEmits<{
  'update:filters': [filters: FilterConfig]
  'clear-all': []
}>()
const chips = computed(() => {
  void i18n.global.locale.value
  return getActiveFilterChips(props.filters, { hideSource: props.hideSource })
})
function clearAll() {
  emit('update:filters', createDefaultFilterConfig())
  emit('clear-all')
}
</script>

<template>
  <div class="active-filters" :aria-label="t('filter.chips.ariaActive')">
    <div class="active-title"><DdFilter size="14" /><span>{{ t('filter.chips.title') }}</span></div>
    <span v-if="chips.length === 0" class="no-filters">{{ t('filter.chips.none') }}</span>
    <div v-else class="chip-list">
      <span v-for="chip in chips" :key="chip.key" class="filter-chip" :title="chip.label">
        <span>{{ chip.label }}</span>
        <button type="button" :aria-label="t('filter.chips.clearChip', { label: chip.label })" @click="emit('update:filters', clearActiveFilter(filters, chip.key))">
          <DdClose size="12" />
        </button>
      </span>
      <GButton variant="icon" size="xs" @click="clearAll">{{ t('filter.chips.clearAll') }}</GButton>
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
