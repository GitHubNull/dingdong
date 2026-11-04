<template>
  <div class="control-bar">
    <div class="control-group">
      <button
        v-if="!running"
        type="button"
        class="action-btn primary"
        :disabled="positionCount === 0"
        title="开始攻击"
        @click="emit('start')"
      >
        <RiPlayLine size="14" class="mr-1" />开始攻击
      </button>
      <template v-else>
        <button v-if="!paused" type="button" class="action-btn" title="暂停" @click="emit('pause')">
          <RiPauseLine size="14" class="mr-1" />暂停
        </button>
        <button v-else type="button" class="action-btn" title="继续" @click="emit('resume')">
          <RiPlayLine size="14" class="mr-1" />继续
        </button>
        <span v-if="autoPaused" class="auto-pause-tag">已自动暂停</span>
        <button type="button" class="action-btn danger" title="停止攻击" @click="emit('stop')">
          <RiStopLine size="14" class="mr-1" />停止
        </button>
      </template>
      <button type="button" class="action-btn" :disabled="resultsCount === 0" title="清空结果" @click="emit('clear')">
        <RiDeleteBinLine size="14" class="mr-1" />清空
      </button>
      <button type="button" class="action-btn" title="攻击设置（并发/节流/Grep）" @click="emit('open-settings')">
        <RiSettings3Line size="14" class="mr-1" />设置
      </button>
    </div>

    <div class="progress-group">
      <span class="progress-text">
        {{ done.toLocaleString() }} / {{ total.toLocaleString() }}
      </span>
      <div class="progress-track">
        <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
      </div>
      <span v-if="errorCount > 0" class="error-count">错误 {{ errorCount }}</span>
      <span v-if="finishReason" class="finish-tag" :class="finishReason">
        {{ finishLabel }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  RiDeleteBinLine,
  RiPauseLine,
  RiPlayLine,
  RiSettings3Line,
  RiStopLine
} from '@remixicon/vue'

interface Props {
  running: boolean
  paused: boolean
  autoPaused: boolean
  done: number
  total: number
  errorCount: number
  finishReason: string | null
  positionCount: number
  resultsCount: number
}

const props = defineProps<Props>()

const emit = defineEmits<{
  start: []
  pause: []
  resume: []
  stop: []
  clear: []
  'open-settings': []
}>()

const progressPercent = computed(() =>
  props.total > 0 ? Math.min(100, Math.round((props.done / props.total) * 100)) : 0
)

const finishLabel = computed(() => {
  switch (props.finishReason) {
    case 'completed':
      return '已完成'
    case 'stopped':
      return '已停止'
    case 'error':
      return '出错'
    default:
      return ''
  }
})
</script>

<style scoped>
.control-bar {
  @apply flex items-center justify-between gap-3 px-2 py-1.5 border-b border-gray-200 bg-gray-50 flex-wrap;
}

.control-group {
  @apply flex items-center gap-1.5;
}

.action-btn {
  @apply inline-flex items-center text-xs px-2 py-1 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed;
}

.action-btn.primary {
  @apply bg-blue-600 text-white border-blue-600 hover:bg-blue-700;
}

.action-btn.danger {
  @apply text-red-600 border-red-300 hover:bg-red-50;
}

.auto-pause-tag {
  @apply text-xs px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 whitespace-nowrap;
}

.progress-group {
  @apply flex items-center gap-2 flex-1 min-w-0 justify-end;
}

.progress-text {
  @apply text-xs text-gray-600 font-mono whitespace-nowrap;
}

.progress-track {
  @apply w-40 h-1.5 bg-gray-200 rounded overflow-hidden;
}

.progress-fill {
  @apply h-full bg-blue-500 transition-all duration-200;
}

.error-count {
  @apply text-xs text-red-500 whitespace-nowrap;
}

.finish-tag {
  @apply text-xs px-1.5 py-0.5 rounded whitespace-nowrap;
}

.finish-tag.completed {
  @apply bg-green-100 text-green-700;
}

.finish-tag.stopped {
  @apply bg-orange-100 text-orange-700;
}

.finish-tag.error {
  @apply bg-red-100 text-red-700;
}
</style>
