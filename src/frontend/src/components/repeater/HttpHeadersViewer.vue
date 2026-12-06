<!--
  HTTP Headers 查看器组件
  显示请求或响应的头部信息
-->
<template>
  <div class="http-headers-viewer">
    <div class="headers-content" :style="fontStyle">
      <div v-if="Object.keys(headers).length === 0" class="empty-headers">
        <GEmpty size="small" :description="t('repeater.viewer.noHeaders')" />
      </div>
      <table v-else class="headers-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Value</th>
            <th class="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(value, name) in headers" :key="name" class="header-row">
            <td class="header-name">{{ name }}</td>
            <td class="header-value">{{ value }}</td>
            <td class="header-actions">
              <button
                class="action-btn"
                @click="copyHeader(name, value)"
                :title="t('repeater.viewer.copy')"
                :aria-label="t('repeater.viewer.copy')"
              >
                <RiFileCopyLine size="14" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    
    <!-- 工具栏 -->
    <div class="headers-toolbar">
      <button
        class="toolbar-btn"
        @click="copyAllHeaders"
        :disabled="Object.keys(headers).length === 0"
      >
        <RiFileCopyLine size="14" />
        {{ t('repeater.viewer.copyAll') }}
      </button>
      <span class="header-count">{{ t('repeater.viewer.headerCount', { count: Object.keys(headers).length }) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

const { t } = useI18n()
import { RiFileCopyLine } from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'

// Props
interface Props {
  headers: Record<string, string>
  fontSettings: {
    family: string
    size: number
    lineHeight: number
  }
}

const props = defineProps<Props>()

// Emits
interface Emits {
  (e: 'copy', content: string): void
}

const emit = defineEmits<Emits>()

// 计算属性
const fontStyle = computed(() => ({
  fontFamily: props.fontSettings.family,
  fontSize: props.fontSettings.size + 'px',
  lineHeight: props.fontSettings.lineHeight
}))

// 方法
const copyHeader = (name: string, value: string) => {
  const content = `${name}: ${value}`
  emit('copy', content)
}

const copyAllHeaders = () => {
  const content = Object.entries(props.headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n')
  emit('copy', content)
}
</script>

<style scoped>
.http-headers-viewer {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.headers-content {
  flex: 1;
  overflow: auto;
  padding: 1rem;
}

.empty-headers {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: #6b7280;
  padding: 2rem;
}

.headers-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.headers-table th,
.headers-table td {
  padding: 0.5rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid #e5e7eb;
}

.headers-table th {
  background: #f9fafb;
  font-weight: 600;
  color: #374151;
  position: sticky;
  top: 0;
}

.header-name {
  font-weight: 500;
  color: #059669;
  width: 200px;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-value {
  color: #374151;
  word-break: break-all;
}

.actions-col {
  width: 60px;
}

.header-actions {
  text-align: center;
}

.action-btn {
  padding: 0.25rem;
  border: none;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  border-radius: 0.25rem;
  transition: all 0.15s ease;
}

.action-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.headers-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.toolbar-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #374151;
  border-radius: 0.375rem;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.15s ease;
}

.toolbar-btn:hover:not(:disabled) {
  background: #f9fafb;
  border-color: #9ca3af;
}

.toolbar-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.header-count {
  font-size: 0.875rem;
  color: #6b7280;
}
</style>