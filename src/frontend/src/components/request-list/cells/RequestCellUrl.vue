<!--
  URL单元格组件
  显示格式化的URL，支持复制和跳转
-->
<template>
  <div class="url-cell-content">
    <span class="url-text" :title="fullUrl">{{ displayUrl }}</span>
    <div class="url-actions">
      <button
        class="action-btn copy-btn"
        @click.stop="copyUrl"
        title="复制URL"
        aria-label="复制URL"
      >
        <RiFileCopyLine size="14" />
      </button>
      <button
        v-if="isValidHttpUrl"
        class="action-btn open-btn"
        @click.stop="openUrl"
        title="在新标签页打开"
        aria-label="在新标签页打开"
      >
        <RiExternalLinkLine size="14" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RiFileCopyLine, RiExternalLinkLine } from '@remixicon/vue'
import type { RequestItem } from '../../../services/api'
import { formatRequestUrl, getFullUrl } from '../../../utils/request-utils'

interface Props {
  request: RequestItem
  column: string
}

const props = defineProps<Props>()

// 完整URL
const fullUrl = computed(() => getFullUrl(props.request))

// 显示URL（截断）
const displayUrl = computed(() => formatRequestUrl(props.request, 80))

// 检查是否为有效的HTTP URL
const isValidHttpUrl = computed(() => {
  const url = fullUrl.value
  return url.startsWith('http://') || url.startsWith('https://')
})

// 复制URL
const copyUrl = async () => {
  try {
    await navigator.clipboard.writeText(fullUrl.value)
    // TODO: 可以添加toast提示
  } catch (error) {
    console.warn('复制失败:', error)
    // 降级方案
    const textArea = document.createElement('textarea')
    textArea.value = fullUrl.value
    document.body.appendChild(textArea)
    textArea.select()
    document.execCommand('copy')
    document.body.removeChild(textArea)
  }
}

// 打开URL
const openUrl = () => {
  if (isValidHttpUrl.value) {
    window.open(fullUrl.value, '_blank')
  }
}
</script>

<style scoped>
.url-cell-content {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
}

.url-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.url-actions {
  display: flex;
  gap: 0.25rem;
  margin-left: 0.5rem;
  opacity: 0;
  transition: opacity 0.15s ease;
  flex-shrink: 0;
}

.url-cell-content:hover .url-actions {
  opacity: 1;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border: none;
  border-radius: 0.25rem;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  transition: all 0.15s ease;
  font-size: 0.75rem;
}

.action-btn:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}

.copy-btn:hover {
  background: rgb(var(--c-blue-100));
  color: rgb(var(--c-blue-600));
}

.open-btn:hover {
  background: rgb(var(--c-green-100));
  color: rgb(var(--c-emerald-600));
}
</style>