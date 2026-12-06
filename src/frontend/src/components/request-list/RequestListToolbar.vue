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
        {{ t('request.toolbar.selectedCount', { count: selectedCount }) }}
      </div>
      
      <!-- 批量操作按钮 -->
      <div class="batch-actions" v-if="selectedCount > 0">
        <button class="action-btn delete-btn" type="button" @click="$emit('bulk-delete')">
          <RiDeleteBinLine size="14" />
          {{ t('request.batch.deleteSelected') }}
        </button>
        <button class="action-btn repeater-btn" type="button" @click="$emit('send-to-repeater')">
          <RiSendPlaneLine size="14" />
          {{ t('request.batch.sendToRepeater') }}
        </button>
        <button class="action-btn intruder-btn" type="button" @click="$emit('send-to-intruder')">
          <DdIcon name="dd-intruder" size="14" />
          {{ t('request.contextMenu.sendToIntruder') }}
        </button>
        <button class="action-btn mock-btn" type="button" @click="$emit('send-to-mock')">
          <DdIcon name="dd-mock" size="14" />
          {{ t('request.contextMenu.sendToMock') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RiDeleteBinLine, RiSendPlaneLine } from '@remixicon/vue'
import { DdIcon } from '@/components/ui/icon'

interface Props {
  selectedCount: number
}

interface Emits {
  (e: 'bulk-delete'): void
  (e: 'send-to-repeater'): void
  (e: 'send-to-intruder'): void
  (e: 'send-to-mock'): void
}

defineProps<Props>()
defineEmits<Emits>()

const { t } = useI18n()
</script>

<style scoped>
.request-list-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.375rem 0.5rem;
  background: rgb(var(--c-slate-50));
  border-bottom: 1px solid rgb(var(--c-slate-200));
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
  color: rgb(var(--c-gray-700));
}

.select-all-checkbox input[type="checkbox"] {
  width: 1rem;
  height: 1rem;
  cursor: pointer;
}

.select-count {
  color: rgb(var(--c-blue-600));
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
  background: rgb(var(--c-red-50));
  color: rgb(var(--c-red-600));
  border-color: rgb(var(--c-red-200));
}

.delete-btn:hover {
  background: rgb(var(--c-red-100));
  border-color: rgb(var(--c-red-300));
}

.repeater-btn {
  background: rgb(var(--c-blue-50));
  color: rgb(var(--c-blue-600));
  border-color: rgb(var(--c-blue-100));
}

.repeater-btn:hover {
  background: rgb(var(--c-blue-100));
  border-color: rgb(var(--c-blue-300));
}

</style>