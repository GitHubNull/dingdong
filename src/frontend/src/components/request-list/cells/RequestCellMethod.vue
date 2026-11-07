<!--
  HTTP方法单元格组件
  显示带样式的HTTP方法标签
-->
<template>
  <span class="method-badge" :class="methodClass">
    {{ method }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RequestItem } from '../../../services/api/types'
import { getMethodClass } from '../../../utils/request-utils'

interface Props {
  request: RequestItem
  column: string
}

const props = defineProps<Props>()

const method = computed(() => props.request.method || 'UNKNOWN')

const methodClass = computed(() => getMethodClass(method.value))
</script>

<style scoped>
.method-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  text-align: center;
  min-width: 45px;
  display: inline-block;
}

/* HTTP方法样式 */
:global(.method-get) { background: #dcfce7; color: #166534; }
:global(.method-post) { background: #fef3c7; color: #92400e; }
:global(.method-put) { background: #dbeafe; color: #1e40af; }
:global(.method-delete) { background: #fecaca; color: #dc2626; }
:global(.method-patch) { background: #e0e7ff; color: #3730a3; }
:global(.method-head) { background: #f3e8ff; color: #6b21a8; }
:global(.method-options) { background: #f0f9ff; color: #0c4a6e; }
:global(.method-unknown) { background: #f3f4f6; color: #6b7280; }
</style>