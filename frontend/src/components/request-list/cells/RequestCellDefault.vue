<!--
  默认单元格组件
  处理通用的数据显示
-->
<template>
  <span class="cell-content" :title="fullValue">{{ displayValue }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RequestItem } from '../../../services/api/types'

interface Props {
  request: RequestItem
  column: string
  index?: number
}

const props = defineProps<Props>()

// 获取原始值
const rawValue = computed(() => {
  if (props.column === 'index') {
    return props.index
  }
  
  if (props.column === 'dataSequence') {
    return props.request.sequence_number || '-'
  }
  
  return props.request[props.column as keyof RequestItem] || '-'
})

// 格式化显示值
const displayValue = computed(() => {
  const value = rawValue.value
  
  if (value === null || value === undefined) return '-'
  
  // 如果是数字，格式化显示
  if (typeof value === 'number') {
    return value.toLocaleString()
  }
  
  // 如果是字符串且过长，截断显示
  if (typeof value === 'string' && value.length > 50) {
    return value.substring(0, 50) + '...'
  }
  
  return String(value)
})

// 完整值用于提示
const fullValue = computed(() => {
  return String(rawValue.value)
})
</script>

<style scoped>
.cell-content {
  display: block;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>