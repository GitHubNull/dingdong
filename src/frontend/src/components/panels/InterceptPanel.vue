<template>
  <div class="intercept-panel">
    <!-- 顶部控制区域 -->
    <InterceptPanelHeader
      :intercept-enabled="interceptEnabled"
      :queue-length="interceptQueue.length"
      :selected-request="selectedRequest"
      :has-selection="!!selectedRequestId"
      :layout-direction="layoutDirection"
      :rules-count="rulesCount"
      @toggle="toggleIntercept"
      @set-layout="setLayoutDirection"
      @forward-selected="forwardSelected"
      @drop-selected="dropSelected"
      @modify-selected="modifySelected"
      @forward-all="forwardAll"
      @drop-all="dropAll"
      @open-rules="openRulesModal"
    />
    
    <!-- 主内容区域 - 可调整分割布局 -->
    <div class="intercept-content">
      <GSplitter
        :layout="layoutDirection"
        :split="splitRatio"
        :min-size="200"
        :persistent="true"
        persistent-key="intercept-panel-split"
        @resize="handleSplitResize"
        class="intercept-splitter"
      >
        <template #first>
          <!-- 拦截队列部分 -->
          <div class="queue-section">
            <div class="queue-header">
              <h4 class="queue-title">
                {{ t('proxy.intercept.queueTitle') }}
                <span class="queue-count">{{ interceptQueue.length }}</span>
              </h4>
            </div>
            
            <div class="queue-list">
              <div v-if="interceptQueue.length === 0" class="empty-queue">
                <RiInboxLine size="48" class="text-gray-400 mb-3" />
                <p class="text-gray-500 text-sm">{{ t('proxy.intercept.empty') }}</p>
                <p class="text-gray-400 text-xs">{{ t('proxy.intercept.emptyHint') }}</p>
              </div>
              
              <div 
                v-for="request in interceptQueue"
                :key="request.id"
                class="queue-item"
                :class="{ 
                  'selected': selectedRequestId === request.id,
                  'modified': request.is_modified 
                }"
                @click="selectRequest(request)"
              >
                <div class="item-header">
                  <span
                    v-if="isResponseEntry(request)"
                    class="status-badge"
                    :class="getStatusClass(request.statusCode)"
                  >
                    {{ request.statusCode ?? '---' }}
                  </span>
                  <span v-else class="method-badge" :class="getMethodClass(request.method)">
                    <template v-if="isWsEntry(request)">
                      WS {{ request.direction === 'c2s' ? '↑' : '↓' }}
                    </template>
                    <template v-else>{{ request.method }}</template>
                  </span>
                  <span v-if="isWsEntry(request)" class="frame-type-chip">
                    {{ request.frameType === 'binary' ? 'BINARY' : 'TEXT' }}
                  </span>
                  <span v-if="isResponseEntry(request)" class="frame-type-chip">
                    {{ request.responseStatus || t('proxy.intercept.responseChip') }}
                  </span>
                  <RiEditLine v-if="request.is_modified" size="12" class="text-orange-500 ml-1" :title="t('proxy.intercept.modified')" />
                </div>

                <div class="item-url" :title="isWsEntry(request) ? (request.body || request.url) : request.url">
                  <template v-if="isWsEntry(request)">
                    {{ request.frameType === 'binary'
                      ? t('proxy.intercept.byteCount', { count: Math.floor(((request.body?.length ?? 0) * 3) / 4) })
                      : (request.body || request.url) }}
                  </template>
                  <template v-else>{{ request.url }}</template>
                </div>
                
                <div class="item-footer">
                  <span class="item-time">{{ formatTime(request.timestamp) }}</span>
                  <div class="item-actions">
                    <button 
                      class="queue-action-btn modify-btn" 
                      @click.stop="modifyRequest(request.id)"
                      :title="t('proxy.intercept.modify')"
                    >
                      <RiEditLine size="12" />
                    </button>
                    <button 
                      class="queue-action-btn forward-btn" 
                      @click.stop="forwardRequest(request.id)"
                      :title="t('proxy.intercept.forward')"
                    >
                      <RiSendPlaneLine size="12" />
                    </button>
                    <button 
                      class="queue-action-btn drop-btn" 
                      @click.stop="dropRequest(request.id)"
                      :title="t('proxy.intercept.drop')"
                    >
                      <RiCloseLine size="12" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
        
        <template #second>
          <!-- HTTP报文查看器部分 -->
          <div class="message-section">
            <InterceptResponseViewer
              v-if="selectedRequest && isResponseEntry(selectedRequest)"
              :response-data="selectedRequest"
              @modify="modifyRequest"
              @forward="forwardRequest"
              @drop="dropRequest"
            />
            <RequestMessageViewer
              v-else
              :request-data="selectedRequest"
              @modify="modifyRequest"
              @forward="forwardRequest"
              @drop="dropRequest"
            />
          </div>
        </template>
      </GSplitter>
    </div>
  </div>
  
  <!-- 拦截规则配置弹窗 -->
  <InterceptRulesModal
    :visible="showRulesModal"
    :config="interceptConfig"
    :intercept-enabled="interceptEnabled"
    :save-error="rulesSaveError"
    @close="showRulesModal = false"
    @save="handleRulesSave"
  />
  
  <!-- 请求修改弹窗 -->
  <RequestModificationModal
    :visible="showModificationModal"
    :request-id="selectedRequestForModification"
    :kind="selectedModificationKind"
    @close="closeModificationModal"
    @forward="handleModalForward"
  />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import RequestMessageViewer from '../intercept/RequestMessageViewer.vue'
import InterceptResponseViewer from '../intercept/InterceptResponseViewer.vue'
import InterceptRulesModal from '../intercept/InterceptRulesModal.vue'
import RequestModificationModal from '../intercept/RequestModificationModal.vue'
import InterceptPanelHeader from './InterceptPanelHeader.vue'
import GSplitter from '../ui/layout/GSplitter.vue'
import { 
  RiInboxLine,
  RiEditLine,
  RiSendPlaneLine,
  RiCloseLine
} from '@remixicon/vue'
import { useInterceptQueue } from './composables/useInterceptQueue'
import { useInterceptLayout } from './composables/useInterceptLayout'

const { t } = useI18n()

const {
  interceptEnabled,
  selectedRequestId,
  showRulesModal,
  showModificationModal,
  selectedRequestForModification,
  selectedModificationKind,
  interceptConfig,
  rulesCount,
  rulesSaveError,
  interceptQueue,
  selectedRequest,
  toggleIntercept,
  selectRequest,
  modifyRequest,
  isWsEntry,
  isResponseEntry,
  forwardRequest,
  dropRequest,
  forwardAll,
  dropAll,
  handleRulesSave,
  openRulesModal,
  closeModificationModal,
  handleModalForward,
  forwardSelected,
  dropSelected,
  modifySelected,
  getMethodClass,
  getStatusClass,
  formatTime,
  loadInterceptState
} = useInterceptQueue()

const {
  layoutDirection,
  splitRatio,
  setLayoutDirection,
  handleSplitResize,
  loadLayoutPreferences
} = useInterceptLayout()

// 生命周期
onMounted(async () => {
  // 加载布局偏好设置
  loadLayoutPreferences()

  // 初始化拦截状态与队列
  await loadInterceptState()
})
</script>

<style scoped src="./InterceptPanel.styles.css"></style>
