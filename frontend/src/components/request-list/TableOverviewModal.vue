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
      <h3 class="text-lg font-semibold text-gray-900">HTTP历史表格独揽</h3>
    </template>

    <template #header-actions>
      <button
        type="button"
        class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        :title="isFullscreen ? '退出全屏' : '全屏显示'"
        :aria-label="isFullscreen ? '退出全屏' : '全屏显示'"
        @click="isFullscreen = !isFullscreen"
      >
        <RiFullscreenExitLine v-if="isFullscreen" size="16" />
        <RiFullscreenLine v-else size="16" />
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
      <div class="flex w-full items-center justify-between">
        <div class="flex items-center gap-1.5">
          <GDropdown placement="top-start">
            <template #trigger>
              <GButton
                variant="toolbar"
                size="xs"
                icon-only
                :loading="exporting"
                title="导出本页为 XLSX"
                aria-label="导出本页为 XLSX"
              >
                <template #icon>
                  <RiFileExcel2Line size="14" />
                </template>
              </GButton>
            </template>
            <GDropdownItem
              :disabled="exporting || pagedRequests.length === 0"
              @click="exportCurrentPage(false)"
            >
              导出本页全部（{{ pagedRequests.length }} 行）
            </GDropdownItem>
            <GDropdownItem
              :disabled="exporting || selectedOnPageCount === 0"
              @click="exportCurrentPage(true)"
            >
              仅导出选中（{{ selectedOnPageCount }} 行）
            </GDropdownItem>
          </GDropdown>

          <GDropdown placement="top-start">
            <template #trigger>
              <GButton
                variant="toolbar"
                size="xs"
                icon-only
                :loading="capturing"
                title="截图本页表格"
                aria-label="截图本页表格"
              >
                <template #icon>
                  <RiScreenshotLine size="14" />
                </template>
              </GButton>
            </template>
            <GDropdownItem
              :disabled="capturing || pagedRequests.length === 0"
              @click="saveScreenshot"
            >
              另存为 PNG
            </GDropdownItem>
            <GDropdownItem
              :disabled="capturing || pagedRequests.length === 0"
              @click="copyScreenshot"
            >
              复制到剪贴板
            </GDropdownItem>
          </GDropdown>

          <span class="ml-1 text-sm text-gray-500">共 {{ filteredRequests.length }} 条</span>
        </div>

        <GPagination
          :current="page"
          :page-size="pageSize"
          :total="filteredRequests.length"
          :page-size-options="[50, 100, 200]"
          size="small"
          show-size-changer
          @change="handlePageChange"
          @page-size-change="handlePageSizeChange"
        />
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, toRef, watch } from 'vue'
import {
  RiFileExcel2Line,
  RiScreenshotLine,
  RiFullscreenLine,
  RiFullscreenExitLine
} from '@remixicon/vue'
import type { RequestItem } from '@/services/api'
import type { FilterConfig } from '@/composables/useRequestFiltering'
import { filterRequests } from '@/composables/requestFilterUtils'
import GModal from '../ui/feedback/GModal.vue'
import GButton from '../ui/basic/GButton.vue'
import GDropdown from '../ui/feedback/GDropdown.vue'
import GDropdownItem from '../ui/feedback/GDropdownItem.vue'
import GPagination from '../ui/navigation/GPagination.vue'
import RequestListFilters from './RequestListFilters.vue'
import RequestListTable from './RequestListTable.vue'
import { useRequestListExport } from './composables/useRequestListExport'

interface Props {
  modelValue: boolean
  requests: RequestItem[]
  visibleColumns: Record<string, boolean>
  columnWidths: Record<string, number>
  columnOrder: string[]
  currentSelectedId: string | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'request-select': [request: RequestItem]
  'open-column-config': []
}>()

const emptyFilters = (): FilterConfig => ({
  search: '',
  method: '',
  host: '',
  statusCode: '',
  contentType: '',
  timeRange: undefined,
  sizeRange: undefined
})

const selectedIds = ref<Set<string>>(new Set())
const isFullscreen = ref(false)
const filters = reactive<FilterConfig>(emptyFilters())
const page = ref(1)
const pageSize = ref(100)

const filteredRequests = computed(() => filterRequests(props.requests, filters))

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

const resetFilters = () => {
  Object.assign(filters, emptyFilters())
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
