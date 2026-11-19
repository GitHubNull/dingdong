<template>
  <div class="repeater-module">
    <!-- 使用可拖拽重放器布局 -->
    <ResizableRepeaterLayout>
      <!-- 左上：原始请求列表 -->
      <template #original-requests>
        <div class="manager-section original-section">
          <div class="section-header">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="section-title">{{ t('repeater.sendSection') }}</span>
              <button
                type="button"
                class="section-toggle"
                :title="originalFiltersCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
                @click="originalFiltersCollapsed = !originalFiltersCollapsed"
              >
                <RiArrowDownSLine v-if="originalFiltersCollapsed" size="14" />
                <RiArrowUpSLine v-else size="14" />
              </button>
            </div>
            <div class="section-actions">
              <button class="action-btn" @click="deleteSelectedOriginal">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
          </div>
          <div class="section-content">
            <OriginalRequestList
              :requests="originalRequests"
              :selected-id="selectedOriginalId"
              :filters-collapsed="originalFiltersCollapsed"
              @select="handleSelectOriginal"
              @multi-select="handleOriginalMultiSelect"
              @delete-selected="handleDeleteOriginalRequests"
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
                <RiArrowDownSLine v-if="historyFiltersCollapsed" size="14" />
                <RiArrowUpSLine v-else size="14" />
              </button>
            </div>
            <div class="section-actions">
              <button class="action-btn" @click="clearHistory">
                <RiDeleteBinLine size="16" />
              </button>
            </div>
          </div>
          <div class="section-content">
            <ReplayHistoryList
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
          <div class="panel-header">
            <h3 class="panel-title">
              <RiCodeLine size="18" class="mr-2" />
              {{ t('repeater.module.detailTitle') }}
            </h3>
            <div class="panel-actions" v-if="selectedRepeaterRequest">
              <button class="action-btn primary" @click="replayRequest">
                <RiPlayLine size="16" class="mr-1" />
                {{ t('repeater.module.replayRequest') }}
              </button>
              <button class="action-btn" @click="copyRequest">
                <RiFileCopyLine size="16" class="mr-1" />
                {{ t('repeater.module.copy') }}
              </button>
            </div>
          </div>
          
          <div class="panel-content">
            <RepeaterContentPanel
              ref="contentPanelRef"
              :selected-request="selectedRepeaterRequest"
              :selected-response="selectedRepeaterResponse"
              :selection-version="selectionVersion"
              @replay="handleReplayRequest"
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
import GModal from '@/components/ui/feedback/GModal.vue'
import type { RequestItem } from '@/services/api'
import { computed, nextTick, ref, watch } from 'vue'
import { RiDeleteBinLine, RiCodeLine, RiPlayLine, RiFileCopyLine, RiArrowDownSLine, RiArrowUpSLine } from '@remixicon/vue'
import { getReplayOriginalRequestId, scopeReplayHistory } from '@/components/repeater/composables/replayHistoryUtils'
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

const selectedOriginalIds = ref<string[]>([])
// 两个列表的过滤区默认收缩，省出空间显示数据
const originalFiltersCollapsed = ref(true)
const historyFiltersCollapsed = ref(true)
const hasOriginalSelection = computed(() => selectedOriginalIds.value.length > 0)
const scopedReplayHistory = computed(() => scopeReplayHistory(
  replayHistory.value,
  selectedOriginalIds.value
))
const handleOriginalMultiSelect = (requestIds: string[]) => {
  selectedOriginalIds.value = requestIds.map(String)
}

watch(originalRequests, requests => {
  const availableIds = new Set(requests.map(request => String(request.id)))
  selectedOriginalIds.value = selectedOriginalIds.value.filter(id => availableIds.has(id))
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
const handleReplayAgain = async (item: any) => {
  const originalId = getReplayOriginalRequestId(item)
  const originalRequest = originalRequests.value.find(request => String(request.id) === originalId)
  const historyRequest = item.request || item.originalRequest
  const request = originalRequest || historyRequest
  if (!request) return

  selectedHistoryId.value = item.id
  selectedOriginalId.value = originalId
  selectedRepeaterRequest.value = {
    ...request,
    id: request.id ?? originalId ?? '',
    requestBody: request.requestBody ?? request.body ?? ''
  }
  selectedRepeaterResponse.value = null
  await nextTick()
  await contentPanelRef.value?.replay()
}

const {
  deleteSelectedOriginal,
  handleReplayRequest,
  handleUpdateRequest,
  replayRequest,
  copyRequest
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
