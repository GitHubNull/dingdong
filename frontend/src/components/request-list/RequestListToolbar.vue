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
        <button class="action-btn delete-btn" @click="$emit('bulk-delete')">
          <RiDeleteBinLine size="14" />
          删除选中
        </button>
        <button class="action-btn repeater-btn" @click="$emit('send-to-repeater')">
          <RiSendPlaneLine size="14" />
          发送到重放器
        </button>
      </div>
      
      <!-- 数据管理按钮 -->
      <div class="data-management-actions" v-if="selectedCount === 0">
        <button class="action-btn clear-btn" @click="$emit('clear-history')" title="清空所有历史记录">
          <RiEraserLine size="14" />
          清空历史
        </button>
        <button class="action-btn reset-seq-btn" @click="$emit('reset-sequence')" title="重置数据序号">
          <RiRefreshLine size="14" />
          重置序号
        </button>
        <button class="action-btn debug-btn" @click="$emit('debug-metadata')" title="调试元数据">
          <RiInformationLine size="14" />
          调试元数据
        </button>
      </div>
    </div>

    <!-- 右侧拦截控制 -->
    <div class="intercept-controls">
      <label class="intercept-toggle">
        <input type="checkbox" :checked="interceptEnabled" @change="handleInterceptToggle"/>
        <span class="toggle-slider"></span>
        <span class="toggle-label">拦截</span>
      </label>
      <div class="intercept-status" :class="{ active: interceptEnabled }">
        <span>{{ interceptEnabled ? '拦截开启' : '拦截关闭' }}</span>
        <span v-if="interceptQueueCount > 0" class="queue-count">{{ interceptQueueCount }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiDeleteBinLine, RiSendPlaneLine, RiEraserLine, RiRefreshLine, RiInformationLine } from '@remixicon/vue'

interface Props {
  selectedCount: number
  interceptEnabled: boolean
  interceptQueueCount: number
}

interface Emits {
  (e: 'intercept-toggle', value: boolean): void
  (e: 'bulk-delete'): void
  (e: 'send-to-repeater'): void
  (e: 'reset-sequence'): void
  (e: 'debug-metadata'): void
  (e: 'clear-history'): void
}

defineProps<Props>()
const emit = defineEmits<Emits>()

const handleInterceptToggle = (event: Event) => {
  const target = event.target as HTMLInputElement
  emit('intercept-toggle', target.checked)
}
</script>

<style scoped>
.request-list-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  min-height: 3rem;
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

.batch-actions, .data-management-actions {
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

.reset-seq-btn, .debug-btn {
  background: #f9fafb;
  color: #6b7280;
  border-color: #e5e7eb;
}

.reset-seq-btn:hover, .debug-btn:hover {
  background: #f3f4f6;
  border-color: #d1d5db;
  color: #374151;
}

.intercept-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.intercept-toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: #374151;
}

.intercept-toggle input[type="checkbox"] {
  display: none;
}

.toggle-slider {
  position: relative;
  width: 2.75rem;
  height: 1.5rem;
  background: #e5e7eb;
  border-radius: 0.75rem;
  transition: background 0.15s ease;
}

.toggle-slider::before {
  content: '';
  position: absolute;
  top: 0.125rem;
  left: 0.125rem;
  width: 1.25rem;
  height: 1.25rem;
  background: white;
  border-radius: 50%;
  transition: transform 0.15s ease;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.intercept-toggle input:checked + .toggle-slider {
  background: #2563eb;
}

.intercept-toggle input:checked + .toggle-slider::before {
  transform: translateX(1.25rem);
}

.intercept-status {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.375rem 0.75rem;
  background: #f3f4f6;
  border-radius: 0.375rem;
  font-size: 0.75rem;
  color: #6b7280;
}

.intercept-status.active {
  background: #dbeafe;
  color: #2563eb;
}

.queue-count {
  background: #ef4444;
  color: white;
  padding: 0.125rem 0.375rem;
  border-radius: 0.5rem;
  font-size: 0.625rem;
  font-weight: 600;
  min-width: 1.25rem;
  text-align: center;
}
</style>