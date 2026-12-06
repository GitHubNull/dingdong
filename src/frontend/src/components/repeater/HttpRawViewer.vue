<!--
  HTTP Raw 查看器组件
  显示原始的HTTP消息内容
-->
<template>
  <div class="http-raw-viewer">
    <div class="raw-content" :style="fontStyle">
      <div v-if="!content" class="empty-content">
        <GEmpty size="small" :description="t('repeater.viewer.noContent')" />
      </div>
      <pre v-else class="raw-text">{{ content }}</pre>
    </div>
    
    <!-- 工具栏 -->
    <div class="raw-toolbar">
      <div class="toolbar-left">
        <span class="content-info">
          Raw · {{ contentSize }}
        </span>
      </div>
      <div class="toolbar-right">
        <button
          class="toolbar-btn"
          @click="copyContent"
          :disabled="!content"
        >
          <RiFileCopyLine size="14" />
          {{ t('repeater.viewer.copy') }}
        </button>
        <button
          class="toolbar-btn"
          @click="downloadContent"
          :disabled="!content"
        >
          <RiDownloadLine size="14" />
          {{ t('repeater.viewer.download') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'

const { t } = useI18n()
import { RiFileCopyLine, RiDownloadLine } from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'

// Props
interface Props {
  content: string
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
  (e: 'download', content: string, filename: string): void
}

const emit = defineEmits<Emits>()

// 计算属性
const fontStyle = computed(() => ({
  fontFamily: props.fontSettings.family,
  fontSize: props.fontSettings.size + 'px',
  lineHeight: props.fontSettings.lineHeight
}))

const contentSize = computed(() => {
  if (!props.content) return '0 B'
  const size = new Blob([props.content]).size
  return formatSize(size)
})

// 方法
const formatSize = (bytes: number): string => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

const copyContent = () => {
  emit('copy', props.content)
}

const downloadContent = () => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `http-message-${timestamp}.txt`
  emit('download', props.content, filename)
}
</script>

<style scoped>
.http-raw-viewer {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.raw-content {
  flex: 1;
  overflow: auto;
  padding: 1rem;
}

.empty-content {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: #6b7280;
  padding: 2rem;
}

.raw-text {
  margin: 0;
  padding: 1rem;
  background: #1f2937;
  color: #f9fafb;
  border-radius: 0.375rem;
  overflow: auto;
  white-space: pre;
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  line-height: 1.4;
}

.raw-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-top: 1px solid #e2e8f0;
  flex-shrink: 0;
}

.toolbar-left,
.toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.content-info {
  font-size: 0.875rem;
  color: #6b7280;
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
</style>