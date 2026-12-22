<template>
  <div class="repeater-module">
    <!-- 使用可拖拽重放器布局 -->
    <ResizableRepeaterLayout>
      <!-- 左上：原始请求列表（无标题行，折叠/清空控件在列表工具行内） -->
      <template #original-requests>
        <div class="manager-section original-section">
          <div class="section-content">
            <OriginalRequestList
              :requests="originalRequests"
              :selected-id="selectedOriginalId"
              :filters-collapsed="originalFiltersCollapsed"
              :focus-id="focusRequestId"
              @select="handleSelectOriginal"
              @multi-select="handleOriginalMultiSelect"
              @delete-selected="handleDeleteOriginalRequests"
              @delete-current="deleteSelectedOriginal"
              @toggle-filters="originalFiltersCollapsed = !originalFiltersCollapsed"
            />
          </div>
        </div>
      </template>

      <!-- 左下：重放历史列表 -->
      <template #replay-history>
        <div class="manager-section history-section">
          <div class="section-header">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="section-title">{{ t('repeater.module.historyTitle') }}</span>
              <button
                type="button"
                class="section-toggle"
                :title="historyFiltersCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
                @click="historyFiltersCollapsed = !historyFiltersCollapsed"
              >
                <DdChevronDown v-if="historyFiltersCollapsed" size="14" />
                <DdChevronUp v-else size="14" />
              </button>
            </div>
            <div class="section-actions">
              <button
                type="button"
                class="action-btn"
                :title="t('repeater.history.columnConfigTitle')"
                :aria-label="t('repeater.history.columnConfigTitle')"
                @click="historyListRef?.openColumnConfig()"
              >
                <DdSettings size="16" />
              </button>
              <button class="action-btn" @click="clearHistory">
                <DdDelete size="16" />
              </button>
            </div>
          </div>
          <div class="section-content">
            <ReplayHistoryList
              ref="historyListRef"
              :history="scopedReplayHistory"
              :selected-id="selectedHistoryId"
              :has-original-selection="hasOriginalSelection"
              :filters-collapsed="historyFiltersCollapsed"
              @select="handleSelectHistory"
              @replay-again="handleReplayAgain"
              @compare="handleCompare"
              @delete="handleDeleteHistory"
            />
          </div>
        </div>
      </template>

      <!-- 右侧：请求/响应查看区域 -->
      <template #content>
        <div class="repeater-content-panel">
          <div class="panel-content">
            <RepeaterContentPanel
              ref="contentPanelRef"
              :selected-request="selectedRepeaterRequest"
              :selected-response="selectedRepeaterResponse"
              :selection-version="selectionVersion"
              @update-request="handleUpdateRequest"
              @replay-completed="handleReplayCompleted"
            />
          </div>
        </div>
      </template>
    </ResizableRepeaterLayout>

    <!-- 对比差异弹窗 -->
    <GModal 
      v-model="showDiffDialog"
      :title="t('repeater.module.diffTitle')"
      size="large"
      :width="1000"
      :height="600"
    >
      <DiffViewer
        :original-text="diffData.originalText"
        :new-text="diffData.modifiedText"
      />
    </GModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ResizableRepeaterLayout from '@/components/layout/ResizableRepeaterLayout.vue'

const { t } = useI18n()
import OriginalRequestList from '@/components/repeater/OriginalRequestList.vue'
import ReplayHistoryList from '@/components/repeater/ReplayHistoryList.vue'
import RepeaterContentPanel from '@/components/repeater/RepeaterContentPanel.vue'
import DiffViewer from '@/components/common/DiffViewer.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import type { RequestItem } from '@/services/api'
import { computed, nextTick, ref, watch } from 'vue'
import { DdChevronDown, DdChevronUp, DdDelete, DdSettings } from '@/components/ui/icon/ddCompatIcons'
import { getReplayOriginalRequestId, scopeReplayHistory } from '@/components/repeater/composables/replayHistoryUtils'
import { repeaterEntry } from '@/stores/repeaterEntry'
import { repeaterViewStore } from '@/stores/repeaterView'
import { useRepeaterModuleState } from './composables/useRepeaterModuleState'
import { useRepeaterSelection } from './composables/useRepeaterSelection'
import { useRepeaterHistory } from './composables/useRepeaterHistory'
import { useRepeaterActions } from './composables/useRepeaterActions'

// 定义props接受外部传入的请求
interface Props {
  receivedRequests?: RequestItem[]
}

const props = withDefaults(defineProps<Props>(), {
  receivedRequests: () => []
})

const {
  originalRequests,
  replayHistory,
  selectedOriginalId,
  selectedHistoryId,
  selectedRepeaterRequest,
  selectedRepeaterResponse,
  selectionVersion,
  saveRepeaterData
} = useRepeaterModuleState(() => props.receivedRequests)

const selectedOriginalIds = repeaterViewStore.selectedOriginalIds
// 两个列表的过滤区默认收缩，省出空间显示数据
const originalFiltersCollapsed = ref(true)
const historyFiltersCollapsed = ref(true)
const hasOriginalSelection = computed(() => selectedOriginalIds.value.size > 0)
const scopedReplayHistory = computed(() => scopeReplayHistory(
  replayHistory.value,
  selectedOriginalIds.value
))
const handleOriginalMultiSelect = (requestIds: string[]) => {
  selectedOriginalIds.value = new Set(requestIds.map(String))
}

watch(originalRequests, requests => {
  const availableIds = new Set(requests.map(request => String(request.id)))
  const next = new Set([...selectedOriginalIds.value].filter(id => availableIds.has(id)))
  if (next.size !== selectedOriginalIds.value.size) selectedOriginalIds.value = next
})

const {
  handleSelectOriginal,
  handleSelectHistory,
  handleDeleteOriginalRequests
} = useRepeaterSelection({
  originalRequests,
  selectedOriginalId,
  selectedHistoryId,
  selectedRepeaterRequest,
  selectedRepeaterResponse,
  selectionVersion,
  saveRepeaterData
})

// 自动跳转定位：消费「发送到重放」登记的待定位条目，选中并滚动到可见
// 同时监听目标 id 列表：模块首次挂载时持久化/ inbox 加载是异步的，目标出现后需再次尝试定位
const focusRequestId = ref<string | null>(null)
const originalIdSignature = computed(() => originalRequests.value.map(request => String(request.id)).join('\u0000'))
watch(
  [() => repeaterEntry.pendingFocusId.value, originalIdSignature],
  async ([id]) => {
    if (!id) return
    await nextTick()
    const target = originalRequests.value.find(request => String(request.id) === id)
    if (!target) return
    handleSelectOriginal(target)
    focusRequestId.value = id
    repeaterEntry.consumeFocus(id)
  },
  { immediate: true }
)

// 模块重挂后按持久化的选中 id 重建右侧详情（选中目标或历史记录）
const historyIdSignature = computed(() => replayHistory.value.map((item: any) => String(item.id)).join('\u0000'))
watch(
  [selectedOriginalId, selectedHistoryId, originalIdSignature, historyIdSignature],
  () => {
    if (selectedRepeaterRequest.value) return
    // 应用重启恢复单个选中目标时同步补回勾选高亮（会话内多选仍由 store 保留）
    if (selectedOriginalId.value !== null && selectedOriginalIds.value.size === 0) {
      selectedOriginalIds.value = new Set([String(selectedOriginalId.value)])
    }
    if (selectedHistoryId.value !== null) {
      const item = replayHistory.value.find(
        (record: any) => String(record.id) === String(selectedHistoryId.value)
      )
      if (item) {
        handleSelectHistory(item)
        return
      }
    }
    if (selectedOriginalId.value !== null) {
      const target = originalRequests.value.find(
        request => String(request.id) === String(selectedOriginalId.value)
      )
      if (target) handleSelectOriginal(target)
    }
  },
  { immediate: true }
)

const {
  showDiffDialog,
  diffData,
  handleCompare,
  handleDeleteHistory,
  handleReplayCompleted,
  clearHistory
} = useRepeaterHistory({
  replayHistory,
  selectedHistoryId,
  selectedRepeaterRequest,
  selectedRepeaterResponse,
  originalRequests,
  saveRepeaterData
})

const contentPanelRef = ref<{ replay: () => Promise<void> } | null>(null)
const historyListRef = ref<{ openColumnConfig: () => void } | null>(null)
const handleReplayAgain = async (item: any) => {
  const originalId = getReplayOriginalRequestId(item)
  const originalRequest = originalRequests.value.find(request => String(request.id) === originalId)
  const historyRequest = item.request || item.originalRequest
  // 与历史行选中同源：历史快照的已定义字段（含 manualPipeline 绑定）覆盖原条目，避免重放/展示绑定不一致。
  const definedHistory = historyRequest
    ? Object.fromEntries(
        Object.entries(historyRequest).filter(([, value]) => value !== undefined && value !== null)
      )
    : null
  const request = historyRequest
    ? ({ ...(originalRequest ?? {}), ...definedHistory } as RequestItem)
    : originalRequest
  if (!request) return

  selectedHistoryId.value = item.id
  selectedOriginalId.value = originalId
  selectedRepeaterRequest.value = {
    ...request,
    id: request.id ?? originalId ?? '',
    requestBody: request.requestBody ?? (typeof request.body === 'string' ? request.body : '')
  }
  selectedRepeaterResponse.value = null
  await nextTick()
  await contentPanelRef.value?.replay()
}

const {
  deleteSelectedOriginal,
  handleUpdateRequest
} = useRepeaterActions({
  selectedOriginalId,
  selectedHistoryId,
  selectedRepeaterRequest,
  originalRequests,
  replayHistory,
  saveRepeaterData,
  handleDeleteOriginalRequests
})
</script>

<style scoped src="./RepeaterModule.styles.css"></style>
