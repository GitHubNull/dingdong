<!--
  大小单元格组件
  显示格式化的文件大小
-->
<template>
  <span class="size-content" :title="sizeTooltip">{{ displaySize }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RequestItem } from '../../../services/api'
import { formatFileSize, getRequestSize, getResponseSize } from '../../../utils/request-utils'

interface Props {
  request: RequestItem
  column: string
}

const props = defineProps<Props>()

// 获取大小值（字节）
const sizeBytes = computed(() => {
  switch (props.column) {
    case 'requestSize':
      return props.request.requestSize || getRequestSize(props.request)
    case 'responseSize':
      return props.request.responseSize || getResponseSize(props.request)
    default:
      return 0
  }
})

// 显示的大小文本
const displaySize = computed(() => {
  const bytes = sizeBytes.value
  if (bytes === 0) return '-'
  return formatFileSize(bytes)
})

// 工具提示信息
const sizeTooltip = computed(() => {
  const bytes = sizeBytes.value
  if (bytes === 0) return '无大小信息'
  
  const type = props.column === 'requestSize' ? '请求' : '响应'
  return `${type}大小: ${bytes.toLocaleString()} 字节 (${formatFileSize(bytes)})`
})
</script>

<style scoped>
.size-content {
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.75rem;
  color: rgb(var(--c-gray-500));
  white-space: nowrap;
}

/* 大小颜色分级 */
.size-content[title*="B)"]:not([title*="KB"]):not([title*="MB"]):not([title*="GB"]) {
  color: rgb(var(--c-emerald-600)); /* 小文件 - 绿色 */
}

.size-content[title*="KB)"] {
  color: rgb(var(--c-amber-600)); /* 中等文件 - 橙色 */
}

.size-content[title*="MB)"] {
  color: rgb(var(--c-red-600)); /* 大文件 - 红色 */
}

.size-content[title*="GB)"] {
  color: rgb(var(--c-orange-900)); /* 超大文件 - 深红色 */
  font-weight: 600;
}
</style>