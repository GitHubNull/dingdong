<!--
  时间单元格组件
  显示格式化的时间信息
-->
<template>
  <span class="time-content" :title="fullTimeInfo">{{ displayTime }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RequestItem } from '../../../services/api'
import { formatTime } from '../../../utils/request-utils'

interface Props {
  request: RequestItem
  column: string
}

const props = defineProps<Props>()

// 根据列类型获取相应的时间值
const timeValue = computed(() => {
  switch (props.column) {
    case 'timestamp':
      return props.request.timestamp
    case 'responseTime':
      return props.request.duration || props.request.responseTime
    default:
      return null
  }
})

// 显示的时间文本
const displayTime = computed(() => {
  const value = timeValue.value
  
  if (!value) return '-'
  
  if (props.column === 'responseTime') {
    // 响应时间显示为毫秒
    const ms = typeof value === 'number' ? value : parseInt(String(value))
    if (isNaN(ms)) return '-'
    
    if (ms < 1000) {
      return `${ms}ms`
    } else if (ms < 60000) {
      return `${(ms / 1000).toFixed(1)}s`
    } else {
      const minutes = Math.floor(ms / 60000)
      const seconds = ((ms % 60000) / 1000).toFixed(1)
      return `${minutes}m ${seconds}s`
    }
  }
  
  if (props.column === 'timestamp') {
    // 时间戳显示为时:分:秒格式
    return formatTime(new Date(value), 'time')
  }

  return String(value)
})

// 完整时间信息用于工具提示
const fullTimeInfo = computed(() => {
  const value = timeValue.value
  
  if (!value) return '无时间信息'
  
  if (props.column === 'responseTime') {
    const ms = typeof value === 'number' ? value : parseInt(String(value))
    if (isNaN(ms)) return '无效的响应时间'
    return `响应时间: ${ms}ms`
  }
  
  if (props.column === 'timestamp') {
    return `时间戳: ${formatTime(new Date(value), 'datetime')}`
  }
  
  return String(value)
})
</script>

<style scoped>
.time-content {
  font-family: 'JetBrains Mono', 'Monaco', 'Consolas', monospace;
  font-size: 0.75rem;
  color: rgb(var(--c-gray-500));
  white-space: nowrap;
}

/* 响应时间特殊样式 */
.time-content[title*="响应时间"] {
  color: rgb(var(--c-emerald-600));
  font-weight: 600;
}

/* 快速响应 (<100ms) */
.time-content[title*="ms"]:not([title*="100ms"]):not([title*="200ms"]):not([title*="300ms"]):not([title*="400ms"]):not([title*="500ms"]):not([title*="600ms"]):not([title*="700ms"]):not([title*="800ms"]):not([title*="900ms"]) {
  color: rgb(var(--c-emerald-600));
}

/* 中等响应 (100-500ms) */
.time-content[title*="100ms"],
.time-content[title*="200ms"],
.time-content[title*="300ms"],
.time-content[title*="400ms"],
.time-content[title*="500ms"] {
  color: rgb(var(--c-amber-600));
}

/* 慢响应 (>500ms) */
.time-content[title*="600ms"],
.time-content[title*="700ms"],
.time-content[title*="800ms"],
.time-content[title*="900ms"],
.time-content[title*="s"] {
  color: rgb(var(--c-red-600));
}
</style>