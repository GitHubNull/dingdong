<template>
  <div class="websocket-history-panel">
    <ResizableRepeaterLayout storage-key="dingdong_websocket_layout">
      <template #original-requests>
        <div class="pane-section">
          <WebSocketSessionList />
        </div>
      </template>

      <template #replay-history>
        <div class="pane-section">
          <WebSocketFrameList />
        </div>
      </template>

      <template #content>
        <div class="pane-section detail-pane">
          <WebSocketMessageDetail
            :selected-message="selectedMessage"
            class="message-detail-embedded"
          />
        </div>
      </template>
    </ResizableRepeaterLayout>
  </div>
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import ResizableRepeaterLayout from '@/components/layout/ResizableRepeaterLayout.vue'
import WebSocketSessionList from '@/components/websocket/WebSocketSessionList.vue'
import WebSocketFrameList from '@/components/websocket/WebSocketFrameList.vue'
import WebSocketMessageDetail from '@/components/common/WebSocketMessageDetail.vue'
import { wsStore } from '@/stores/websocket'

const selectedMessage = wsStore.selectedMessage

onMounted(() => {
  wsStore.init()
})
</script>

<style scoped>
.websocket-history-panel {
  @apply h-full w-full bg-white;
}

.pane-section {
  @apply h-full w-full min-h-0 overflow-hidden;
}

.detail-pane {
  @apply border-l border-gray-200;
}

.message-detail-embedded {
  @apply h-full border-0;
}
</style>
