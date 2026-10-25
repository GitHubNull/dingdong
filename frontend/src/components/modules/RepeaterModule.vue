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
              @filter-change="handleOriginalFilter"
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
              :history="replayHistory"
              :selected-id="selectedHistoryId"
              @select="handleSelectHistory"
              @filter-change="handleHistoryFilter"
              @replay-again="handleReplayAgain"
              @compare="handleCompare"
              @delete-item="handleDeleteHistory"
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
import { RiDeleteBinLine, RiCodeLine, RiPlayLine, RiFileCopyLine, RiCursorLine } from '@remixicon/vue'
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
  clearHistory,
  handleHistoryFilter
} = useRepeaterHistory({
  replayHistory,
  selectedHistoryId,
  selectedRepeaterRequest,
  selectedRepeaterResponse,
  originalRequests,
  saveRepeaterData
})

const {
  deleteSelectedOriginal,
  handleOriginalFilter,
  handleReplayAgain,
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
