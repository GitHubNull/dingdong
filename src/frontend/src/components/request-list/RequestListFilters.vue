<!--
  请求/流量过滤栏：static（原样，弹窗内复用）或 collapsible（收缩 / 内联 / 浮窗三态）
-->
<template>
  <Teleport to="body" :disabled="!isFloating">
    <div v-if="!isCollapsed" :class="rootClass" :style="isFloating ? floatStyle : undefined">
      <div v-if="isFloating" class="filter-float-header" @pointerdown="onDragStart">
        <span class="filter-float-title">
          <DdFilter size="14" />
          {{ t('filter.panel.title') }}
        </span>
        <div class="filter-float-actions">
          <GButton variant="icon" size="xs" icon-only :title="t('filter.panel.dock')" :aria-label="t('filter.panel.dock')" @click="setState('inline')">
            <template #icon><DdDock size="14" /></template>
          </GButton>
          <GButton variant="icon" size="xs" icon-only :title="t('filter.panel.collapse')" :aria-label="t('filter.panel.collapse')" @click="setState('collapsed')">
            <template #icon><DdClose size="14" /></template>
          </GButton>
        </div>
      </div>

      <div class="filter-panel-body">
        <div class="flex items-center gap-2 p-2 flex-wrap">
          <GSearchInput
            v-model="searchValue"
            :placeholder="t('filter.quick.urlPlaceholder')"
            size="sm"
            :show-settings="false"
            class="flex-1 min-w-[180px]"
            @search="handleSearch"
          />
          <GMultiSelect
            :model-value="filters.method"
            :options="methodOptions"
            :placeholder="t('filter.meta.allMethods')"
            size="small"
            class="w-36"
            @update:model-value="update({ method: $event })"
          />
          <GInput
            :model-value="filters.host"
            :placeholder="t('filter.quick.hostPlaceholder')"
            size="sm"
            class="w-36"
            @update:model-value="update({ host: $event })"
          />
          <GMultiSelect
            :model-value="filters.statusCode"
            :options="statusOptions"
            :placeholder="t('filter.meta.allStatus')"
            size="small"
            class="w-40"
            @update:model-value="update({ statusCode: $event })"
          />
          <GButton variant="secondary" size="sm" @click="showAdvanced = true">
            <template #icon><DdFilter size="14" /></template>
            {{ advancedLabel }}
            <span v-if="activeCount" class="rounded-full bg-blue-100 px-1.5 text-xs text-blue-700">{{ activeCount }}</span>
          </GButton>
          <GButton variant="icon" size="sm" icon-only :title="t('filter.quick.reset')" :aria-label="t('filter.quick.reset')" @click="emit('reset-filters')">
            <template #icon><DdRefresh size="14" /></template>
          </GButton>
          <template v-if="collapsible && !isFloating">
            <GButton variant="icon" size="sm" icon-only :title="t('filter.panel.float')" :aria-label="t('filter.panel.float')" @click="setState('floating')">
              <template #icon><DdFloat size="14" /></template>
            </GButton>
            <GButton variant="icon" size="sm" icon-only :title="t('filter.panel.collapse')" :aria-label="t('filter.panel.collapse')" @click="setState('collapsed')">
              <template #icon><DdChevronUp size="14" /></template>
            </GButton>
          </template>
          <span class="ml-auto text-xs text-gray-500">{{ t('filter.quick.count', { filtered: filteredCount, total: totalCount }) }}</span>
        </div>

        <ActiveFilterChips v-if="activeCount" :filters="filters" :hide-source="hideSource" @update:filters="update" />
      </div>

      <AdvancedFilterModal v-model="showAdvanced" :filters="filters" :title="advancedLabel" :surface="surface" @apply="update" />
      <div v-if="isFloating" class="filter-float-resize" @pointerdown="onResizeStart" />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronUp, DdClose, DdDock, DdFilter, DdFloat, DdRefresh } from '@/components/ui/icon/ddCompatIcons'
import type { FilterConfig } from '../../composables/useRequestFiltering'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GMultiSelect from '@/components/common/ui/GMultiSelect.vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import AdvancedFilterModal from './filters/AdvancedFilterModal.vue'
import ActiveFilterChips, { getActiveFilterChips } from './filters/ActiveFilterChips.vue'
import {
  filterPanelPref,
  setFilterPanelState,
  type FilterPanelState,
  type FilterPanelSurface
} from '@/stores/filterPanelPrefs'
import { startFloatDrag, startFloatResize } from '@/composables/useFloatWindow'

const { t } = useI18n()
const methodOptions = computed(() =>
  ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS'].map(value => ({ label: value, value }))
)
const statusOptions = computed(() => [
  { value: '200-299', label: t('filter.meta.status2xx') },
  { value: '300-399', label: t('filter.meta.status3xx') },
  { value: '400-499', label: t('filter.meta.status4xx') },
  { value: '500-599', label: t('filter.meta.status5xx') },
  { value: '200', label: '200 OK' }, { value: '404', label: '404 Not Found' },
  { value: '500', label: '500 Internal Server Error' }
])

const props = withDefaults(
  defineProps<{
    filters: FilterConfig
    filteredCount: number
    totalCount: number
    advancedTitle?: string
    /** static=原样展示（弹窗复用）；collapsible=收缩/内联/浮窗三态 */
    mode?: 'static' | 'collapsible'
    /** collapsible 时的偏好存储键（httpHistory / traffic 各自独立） */
    surface?: FilterPanelSurface
  }>(),
  { advancedTitle: undefined, mode: 'static', surface: 'httpHistory' }
)
const emit = defineEmits<{
  'update:filters': [filters: Partial<FilterConfig>]
  'reset-filters': []
}>()

const collapsible = computed(() => props.mode === 'collapsible')
const pref = filterPanelPref(props.surface)
const isFloating = computed(() => collapsible.value && pref.state === 'floating')
// 收缩态完全不渲染，只占表格工具条上的一个开关按钮
const isCollapsed = computed(() => collapsible.value && pref.state === 'collapsed')

const rootClass = computed(() =>
  isFloating.value ? 'filter-float-window' : 'bg-white border-b border-gray-200'
)
const floatStyle = computed(() => ({
  left: `${pref.x}px`,
  top: `${pref.y}px`,
  width: `${pref.width}px`,
  height: `${pref.height}px`
}))

const setState = (state: FilterPanelState) => {
  if (collapsible.value) setFilterPanelState(props.surface, state)
}
const onDragStart = (event: PointerEvent) => startFloatDrag(event, pref)
const onResizeStart = (event: PointerEvent) =>
  startFloatResize(event, pref, { minWidth: 380, minHeight: 160 })

const advancedLabel = computed(() => props.advancedTitle ?? t('filter.modal.title'))
const hideSource = computed(() => props.surface !== 'traffic')
const showAdvanced = ref(false)
const searchValue = ref(props.filters.search)
const activeCount = computed(
  () => getActiveFilterChips(props.filters, { hideSource: hideSource.value }).length
)

function update(filters: Partial<FilterConfig>) {
  emit('update:filters', filters)
}
function handleSearch(query: string) {
  searchValue.value = query
  update({ search: query })
}
watch(() => props.filters.search, value => {
  if (value !== searchValue.value) searchValue.value = value
})
</script>

<style scoped src="./RequestListFilters.styles.css"></style>
