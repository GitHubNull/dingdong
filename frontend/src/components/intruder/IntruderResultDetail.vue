<template>
  <div class="result-detail">
    <div class="detail-header">
      <span class="detail-title">
        <RiFileTextLine size="14" class="mr-1" />
        结果 #{{ row.index }}
        <span v-if="row.isBaseline" class="baseline-badge">基线</span>
        <span v-if="row.autoPause" class="auto-pause-badge">自动暂停</span>
        <span v-if="row.payloads.length" class="payload-summary">
          {{ row.payloads.map((p) => (p === '' ? '∅' : p)).join(' / ') }}
        </span>
      </span>
      <span class="detail-meta">
        <span v-if="!row.error" :class="statusClass">{{ row.statusCode }}</span>
        <span v-else class="text-red-500">请求失败</span>
        <span>{{ row.length }} B</span>
        <span>{{ row.durationMs }}ms</span>
      </span>
    </div>

    <div v-if="row.error" class="error-banner">{{ row.error }}</div>

    <div class="segment-bar">
      <button
        type="button"
        class="segment-btn"
        :class="{ active: segment === 'request' }"
        @click="segment = 'request'"
      >
        请求
      </button>
      <button
        type="button"
        class="segment-btn"
        :class="{ active: segment === 'response' }"
        @click="segment = 'response'"
      >
        响应
      </button>
    </div>

    <div v-if="segment === 'request'" class="detail-body">
      <pre v-if="requestText" class="body-block">{{ requestText }}</pre>
      <div v-else class="missing-hint">
        未记录请求报文。开启「Settings → Attack results → Store requests」后重新攻击即可查看。
      </div>
    </div>

    <div v-else class="detail-body">
      <section class="detail-section">
        <h5 class="section-label">响应头</h5>
        <pre class="headers-block">{{ headersText }}</pre>
      </section>
      <section class="detail-section flex-1 min-h-0">
        <h5 class="section-label">响应体</h5>
        <pre class="body-block">{{ bodyText }}</pre>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiFileTextLine } from '@remixicon/vue'

import type { IntruderResultRow } from '@/services/api'
import { base64DecodeUTF8 } from '@/utils/encoding'

interface Props {
  row: IntruderResultRow
}

const props = defineProps<Props>()

const segment = ref<'request' | 'response'>('response')

const statusClass = computed(() => {
  const code = props.row.statusCode
  if (code >= 500) return 'text-red-600 font-semibold'
  if (code >= 400) return 'text-orange-600 font-semibold'
  if (code >= 300) return 'text-blue-600'
  return 'text-green-600'
})

const requestText = computed(() => {
  if (!props.row.requestBase64) return ''
  try {
    return base64DecodeUTF8(props.row.requestBase64)
  } catch {
    return ''
  }
})

const headersText = computed(() =>
  Object.entries(props.row.responseHeaders)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n') || '（无）'
)

const bodyText = computed(() => {
  if (!props.row.responseBodyBase64) return '（无响应体）'
  const decoded = base64DecodeUTF8(props.row.responseBodyBase64)
  try {
    return JSON.stringify(JSON.parse(decoded), null, 2)
  } catch {
    return decoded
  }
})
</script>

<style scoped>
.result-detail {
  @apply flex flex-col h-full min-h-0 bg-white border-t border-gray-200;
}

.detail-header {
  @apply flex items-center justify-between px-2 py-1.5 border-b border-gray-200 bg-gray-50;
}

.detail-title {
  @apply flex items-center text-xs font-semibold text-gray-700 min-w-0;
}

.baseline-badge {
  @apply ml-1 px-1 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-normal;
}

.auto-pause-badge {
  @apply ml-1 px-1 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-normal;
}

.payload-summary {
  @apply ml-2 text-xs font-normal text-blue-600 truncate;
}

.detail-meta {
  @apply flex items-center gap-2 text-xs text-gray-500;
}

.error-banner {
  @apply mx-2 mt-1 px-2 py-1 text-xs text-red-600 bg-red-50 border border-red-200 rounded;
}

.segment-bar {
  @apply flex items-center gap-0 px-2 pt-1.5;
}

.segment-btn {
  @apply text-xs px-2 py-1 rounded-t border border-b-0 border-gray-300 bg-gray-100 text-gray-500;
}

.segment-btn.active {
  @apply bg-white text-blue-600 font-semibold;
}

.detail-body {
  @apply flex flex-col flex-1 min-h-0 gap-2 p-2;
}

.detail-section {
  @apply flex flex-col gap-1;
}

.section-label {
  @apply text-xs font-semibold text-gray-500 m-0;
}

.headers-block {
  @apply text-xs font-mono bg-gray-50 border border-gray-200 rounded p-1.5 m-0 overflow-auto;
  max-height: 96px;
}

.body-block {
  @apply text-xs font-mono bg-gray-50 border border-gray-200 rounded p-1.5 m-0 overflow-auto flex-1 min-h-0 whitespace-pre-wrap break-all;
}

.missing-hint {
  @apply flex-1 flex items-center justify-center text-xs text-gray-400;
}
</style>
