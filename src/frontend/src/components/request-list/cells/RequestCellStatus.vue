<!--
  状态码单元格组件
  显示带样式的HTTP状态码
-->
<template>
  <span class="status-badge" :class="statusClass">
    {{ statusCode }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RequestItem } from '../../../services/api/types'
import { getStatusClass } from '../../../utils/request-utils'

interface Props {
  request: RequestItem
  column: string
}

const props = defineProps<Props>()

const statusCode = computed(() => props.request.statusCode || '-')

const statusClass = computed(() => getStatusClass(Number(statusCode.value)))
</script>

<style scoped>
.status-badge {
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 600;
  min-width: 40px;
  text-align: center;
  display: inline-block;
}

/* 状态码样式 */
:global(.status-success) { background: rgb(var(--c-green-100)); color: rgb(var(--c-green-800)); }
:global(.status-redirect) { background: rgb(var(--c-amber-100)); color: rgb(var(--c-amber-800)); }
:global(.status-client-error) { background: rgb(var(--c-red-200)); color: rgb(var(--c-red-600)); }
:global(.status-server-error) { background: rgb(var(--c-red-100)); color: rgb(var(--c-red-800)); }
:global(.status-pending) { background: rgb(var(--c-gray-100)); color: rgb(var(--c-gray-500)); }
:global(.status-unknown) { background: rgb(var(--c-gray-100)); color: rgb(var(--c-gray-500)); }
</style>