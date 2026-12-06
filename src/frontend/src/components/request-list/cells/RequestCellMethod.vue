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
:global(.method-get) { background: rgb(var(--c-green-100)); color: rgb(var(--c-green-800)); }
:global(.method-post) { background: rgb(var(--c-amber-100)); color: rgb(var(--c-amber-800)); }
:global(.method-put) { background: rgb(var(--c-blue-100)); color: rgb(var(--c-blue-800)); }
:global(.method-delete) { background: rgb(var(--c-red-200)); color: rgb(var(--c-red-600)); }
:global(.method-patch) { background: rgb(var(--c-indigo-100)); color: rgb(var(--c-indigo-800)); }
:global(.method-head) { background: rgb(var(--c-purple-100)); color: rgb(var(--c-purple-800)); }
:global(.method-options) { background: rgb(var(--c-sky-50)); color: rgb(var(--c-sky-900)); }
:global(.method-unknown) { background: rgb(var(--c-gray-100)); color: rgb(var(--c-gray-500)); }
</style>