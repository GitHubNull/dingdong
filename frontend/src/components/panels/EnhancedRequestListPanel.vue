<!--
  增强请求列表面板 - 重构后的简化版本
  使用新的模块化组件替代原来的2165行巨大文件
-->
<template>
  <div class="enhanced-request-list-panel">
    <RequestListContainer
      :show-columns="true"
      :initial-page-size="100"
      @request-select="handleRequestSelect"
      @requests-delete="handleRequestsDelete"
      @send-to-repeater="handleSendToRepeater"
    />
  </div>
</template>

<script setup lang="ts">
import { defineEmits } from 'vue'
import RequestListContainer from '../request-list/RequestListContainer.vue'
import type { RequestItem } from '../../services/api'

// 事件定义
interface Emits {
  (e: 'request-select', request: RequestItem): void
  (e: 'requests-delete', requestIds: string[]): void
  (e: 'send-to-repeater', requests: RequestItem[]): void
}

const emit = defineEmits<Emits>()

// 事件处理器
const handleRequestSelect = (request: RequestItem) => {
  emit('request-select', request)
}

const handleRequestsDelete = (requestIds: string[]) => {
  emit('requests-delete', requestIds)
}

const handleSendToRepeater = (requests: RequestItem[]) => {
  emit('send-to-repeater', requests)
}
</script>

<style scoped>
.enhanced-request-list-panel {
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>