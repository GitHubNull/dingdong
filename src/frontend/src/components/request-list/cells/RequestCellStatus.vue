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
:global(.status-success) { background: #dcfce7; color: #166534; }
:global(.status-redirect) { background: #fef3c7; color: #92400e; }
:global(.status-client-error) { background: #fecaca; color: #dc2626; }
:global(.status-server-error) { background: #fde2e8; color: #991b1b; }
:global(.status-pending) { background: #f3f4f6; color: #6b7280; }
:global(.status-unknown) { background: #f3f4f6; color: #6b7280; }
</style>