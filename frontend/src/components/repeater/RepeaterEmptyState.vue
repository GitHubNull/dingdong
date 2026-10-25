<!--
  重放器空状态组件
  当没有选中请求时显示的提示信息
-->
<template>
  <div class="repeater-empty-state">
    <div class="empty-content">
      <RiInboxLine size="48" class="empty-icon" />
      <h3 class="empty-title">{{ title }}</h3>
      <p class="empty-description">{{ description }}</p>
      <div v-if="showActions" class="empty-actions">
        <button class="action-btn primary" @click="$emit('create-request')">
          <RiAddLine size="14" />
          创建新请求
        </button>
        <button class="action-btn secondary" @click="$emit('import-request')">
          <RiUploadLine size="14" />
          导入请求
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiInboxLine, RiAddLine, RiUploadLine } from '@remixicon/vue'

interface Props {
  title?: string
  description?: string
  showActions?: boolean
}

interface Emits {
  (e: 'create-request'): void
  (e: 'import-request'): void
}

withDefaults(defineProps<Props>(), {
  title: '单击左侧请求以查看详情',
  description: '选择一个请求来查看完整的请求和响应信息',
  showActions: false
})

defineEmits<Emits>()
</script>

<style scoped>
.repeater-empty-state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fafafa;
}

.empty-content {
  text-align: center;
  max-width: 400px;
  padding: 2rem;
}

.empty-icon {
  color: #d1d5db;
  margin: 0 auto 1.5rem auto;
}

.empty-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: #374151;
  margin: 0 0 0.75rem 0;
}

.empty-description {
  color: #6b7280;
  line-height: 1.5;
  margin: 0 0 2rem 0;
}

.empty-actions {
  display: flex;
  gap: 0.75rem;
  justify-content: center;
  flex-wrap: wrap;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.5rem;
  border: 1px solid transparent;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn.primary {
  background: #3b82f6;
  color: white;
}

.action-btn.primary:hover {
  background: #2563eb;
}

.action-btn.secondary {
  background: white;
  color: #374151;
  border-color: #d1d5db;
}

.action-btn.secondary:hover {
  background: #f9fafb;
  border-color: #9ca3af;
}
</style>