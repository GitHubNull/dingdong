<!--
  表格概览弹窗
  复用请求表格展示当前过滤结果，自带搜索过滤、列配置与分页，不包含详细报文区
-->
<template>
  <GModal
    :model-value="modelValue"
    :size="isFullscreen ? 'fullscreen' : 'xlarge'"
    :mask-closable="false"
    :close-on-escape="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <h3 class="text-lg font-semibold text-gray-900">{{ t('request.overview.title') }}</h3>
    </template>

    <template #header-actions>
      <button
        type="button"
        class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        :title="isFullscreen ? t('common.fullscreenExit') : t('common.fullscreenEnter')"
        :aria-label="isFullscreen ? t('common.fullscreenExit') : t('common.fullscreenEnter')"
        @click="isFullscreen = !isFullscreen"
      >
        <DdFullscreenExit v-if="isFullscreen" size="16" />
        <DdFullscreen v-else size="16" />
      </button>
    </template>

    <div class="overview">
      <RequestListFilters
        :filters="filters"
        :filtered-count="filteredRequests.length"
        :total-count="requests.length"
        @update:filters="applyFilters"
        @reset-filters="resetFilters"
      />

      <div ref="tableRootRef" class="overview__table">
        <RequestListTable
          :requests="pagedRequests"
          :selected-ids="selectedIds"
          :current-selected-id="currentSelectedId"
          sort-column=""
          sort-direction="desc"
          :column-widths="columnWidths"
          :visible-columns="visibleColumns"
          :show-columns="true"
          :show-header-actions="false"
          :compact-actions="true"
          :select-all-state="false"
          :is-indeterminate="false"
          :page-size="pageSize"
          :current-page="page"
          :column-order="columnOrder"
          @row-click="handleRowClick"
          @selection-change="handleSelectionChange"
          @clear-selection="clearSelection"
          @open-column-config="emit('open-column-config')"
        />
      </div>
    </div>

    <template #footer>
      <RequestListFooter
        :exporting="exporting"
        :capturing="capturing"
        :selected-on-page-count="selectedOnPageCount"
        :page-rows-count="pagedRequests.length"
        :current-page="page"
        :page-size="pageSize"
        :total="filteredRequests.length"
        :updating="remoteFilter.updating.value"
        :unevaluated-count="remoteFilter.unevaluatedCount.value"
        :failed-count="remoteFilter.failedCount.value"
        :error="remoteFilter.error.value"
        :warnings="remoteFilter.warnings.value"
        @export="exportCurrentPage"
        @save-screenshot="saveScreenshot"
        @copy-screenshot="copyScreenshot"
        @page-change="handlePageChange"
        @page-size-change="handlePageSizeChange"
        @retry="remoteFilter.retry"
      />
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFullscreen, DdFullscreenExit } from '@/components/ui/icon/ddCompatIcons'
import type { RequestItem } from '@/services/api'
import type { FilterConfig } from '@/composables/useRequestFiltering'
import { useRequestFiltering } from '@/composables/useRequestFiltering'
import { requestsStore } from '@/stores/requests'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import RequestListFilters from './RequestListFilters.vue'
import RequestListTable from './RequestListTable.vue'
import RequestListFooter from './RequestListFooter.vue'
import { useRequestListExport } from './composables/useRequestListExport'

interface Props {
  modelValue: boolean
  requests: RequestItem[]
  visibleColumns: Record<string, boolean>
  columnWidths: Record<string, number>
  columnOrder: string[]
  currentSelectedId: string | null
}

const { t } = useI18n()

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'request-select': [request: RequestItem]
  'open-column-config': []
}>()

const selectedIds = ref<Set<string>>(new Set())
const isFullscreen = ref(false)
const page = ref(1)
const pageSize = ref(100)

const { filters, filteredRequests, remoteFilter, resetFilters } = useRequestFiltering(
  toRef(props, 'requests'),
  { getItemRevision: item => requestsStore.revisions.value[String(item.id)] || 0 }
)

const pagedRequests = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredRequests.value.slice(start, start + pageSize.value)
})

const tableRootRef = ref<HTMLElement | null>(null)

const {
  exporting,
  capturing,
  selectedOnPageCount,
  exportCurrentPage,
  saveScreenshot,
  copyScreenshot
} = useRequestListExport({
  pageRows: pagedRequests,
  selectedIds,
  visibleColumns: toRef(props, 'visibleColumns'),
  columnOrder: toRef(props, 'columnOrder'),
  tableRootRef
})

const applyFilters = (patch: Partial<FilterConfig>) => {
  Object.assign(filters, patch)
}

watch(filters, () => {
  page.value = 1
}, { deep: true })

watch(
  () => props.modelValue,
  open => {
    if (open) {
      resetFilters()
      clearSelection()
      isFullscreen.value = false
      page.value = 1
    }
  }
)

const handleSelectionChange = (ids: string[]) => {
  selectedIds.value = new Set(ids)
}

const clearSelection = () => {
  selectedIds.value = new Set()
}

const handlePageChange = (nextPage: number) => {
  page.value = nextPage
}

const handlePageSizeChange = (size: number) => {
  pageSize.value = size
  page.value = 1
}

// 点击单元格仅切换主列表选中项，弹窗只由关闭按钮退出
const handleRowClick = (request: RequestItem) => {
  emit('request-select', request)
}
</script>

<style scoped>
.overview {
  @apply flex h-full min-h-0 flex-col;
}

.overview__table {
  @apply mt-2 min-h-0 flex-1;
}
</style>
