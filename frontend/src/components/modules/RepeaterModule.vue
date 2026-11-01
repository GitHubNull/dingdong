<template>
  <div class="repeater-module">
    <!-- 使用可拖拽重放器布局 -->
    <ResizableRepeaterLayout>
      <!-- 左上：原始请求列表 -->
      <template #original-requests>
        <div class="manager-section original-section">
          <div class="section-header">
            <span class="section-title">重放发送请求</span>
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
            <span class="section-title">请求重放历史</span>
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
              请求/响应详情
            </h3>
            <div class="panel-actions" v-if="selectedRepeaterRequest">
              <button class="action-btn primary" @click="replayRequest">
                <RiPlayLine size="16" class="mr-1" />
                重放请求
              </button>
              <button class="action-btn" @click="copyRequest">
                <RiFileCopyLine size="16" class="mr-1" />
                复制
              </button>
            </div>
          </div>
          
          <div class="panel-content">
            <!-- 复用现有的重放器内容面板组件 -->
            <RepeaterContentPanel
              v-if="selectedRepeaterRequest"
              ref="contentPanelRef"
              :selected-request="selectedRepeaterRequest"
              :selected-response="selectedRepeaterResponse"
              @replay="handleReplayRequest"
              @update-request="handleUpdateRequest"
              @replay-completed="handleReplayCompleted"
            />
            <div v-else class="empty-state">
              <RiCursorLine size="64" class="text-gray-400 mb-4" />
              <p class="text-gray-500">请选择一个请求查看详情</p>
            </div>
          </div>
        </div>
      </template>
    </ResizableRepeaterLayout>

    <!-- 对比差异弹窗 -->
    <GModal 
      v-model="showDiffDialog"
      title="响应对比"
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
import ResizableRepeaterLayout from '@/components/layout/ResizableRepeaterLayout.vue'
import OriginalRequestList from '@/components/repeater/OriginalRequestList.vue'
import ReplayHistoryList from '@/components/repeater/ReplayHistoryList.vue'
import RepeaterContentPanel from '@/components/repeater/RepeaterContentPanel.vue'
import DiffViewer from '@/components/common/DiffViewer.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { RequestItem } from '@/services/api'
import { computed, nextTick, ref, watch } from 'vue'
import { RiDeleteBinLine, RiCodeLine, RiPlayLine, RiFileCopyLine, RiCursorLine } from '@remixicon/vue'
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
  saveRepeaterData
} = useRepeaterModuleState(() => props.receivedRequests)

const selectedOriginalIds = ref<string[]>([])
const hasOriginalSelection = computed(() => selectedOriginalIds.value.length > 0)
const isAllOriginalsSelected = computed(() => {
  const requests = originalRequests.value
  return requests.length > 0
    && selectedOriginalIds.value.length === requests.length
    && requests.every(request => selectedOriginalIds.value.includes(String(request.id)))
})
const scopedReplayHistory = computed(() => scopeReplayHistory(
  replayHistory.value,
  selectedOriginalIds.value,
  isAllOriginalsSelected.value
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
  selectedRepeaterRequest,
  handleDeleteOriginalRequests
})
</script>

<style scoped src="./RepeaterModule.styles.css"></style>
