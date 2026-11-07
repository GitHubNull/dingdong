<!--
  请求列表工具栏组件
  提供选择控制、批量操作、拦截控制等功能
-->
<template>
  <div class="request-list-toolbar">
    <!-- 左侧选择和操作区域 -->
    <div class="selection-controls">
      <!-- 选择计数显示 -->
      <div class="select-count" v-if="selectedCount > 0">
        已选 {{ selectedCount }} 项
      </div>
      
      <!-- 批量操作按钮 -->
      <div class="batch-actions" v-if="selectedCount > 0">
        <button class="action-btn delete-btn" type="button" @click="$emit('bulk-delete')">
          <RiDeleteBinLine size="14" />
          删除选中
        </button>
        <button class="action-btn repeater-btn" type="button" @click="$emit('send-to-repeater')">
          <RiSendPlaneLine size="14" />
          发送到重放器
        </button>
        <button class="action-btn intruder-btn" type="button" @click="$emit('send-to-intruder')">
          <RiCrosshairLine size="14" />
          发送到入侵器
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiCrosshairLine, RiDeleteBinLine, RiSendPlaneLine } from '@remixicon/vue'

interface Props {
  selectedCount: number
}

interface Emits {
  (e: 'bulk-delete'): void
  (e: 'send-to-repeater'): void
  (e: 'send-to-intruder'): void
}

defineProps<Props>()
defineEmits<Emits>()
</script>

<style scoped>
.request-list-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.375rem 0.5rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  min-height: 2.25rem;
}

.selection-controls {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.select-all-checkbox {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: #374151;
}

.select-all-checkbox input[type="checkbox"] {
  width: 1rem;
  height: 1rem;
  cursor: pointer;
}

.select-count {
  color: #2563eb;
  font-weight: 500;
}

.batch-actions {
  display: flex;
  gap: 0.5rem;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid transparent;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.delete-btn {
  background: #fef2f2;
  color: #dc2626;
  border-color: #fecaca;
}

.delete-btn:hover {
  background: #fee2e2;
  border-color: #fca5a5;
}

.repeater-btn {
  background: #eff6ff;
  color: #2563eb;
  border-color: #dbeafe;
}

.repeater-btn:hover {
  background: #dbeafe;
  border-color: #93c5fd;
}

</style>