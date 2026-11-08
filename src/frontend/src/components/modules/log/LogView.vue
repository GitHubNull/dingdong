<template>
  <div ref="containerRef" class="log-view" @scroll="onScroll">
    <div v-if="notice" class="notice">{{ notice }}</div>
    <div v-if="!rendered.length" class="empty">
      <div class="text-center">
        <RiFileTextLine class="w-8 h-8 mx-auto text-gray-300" />
        <p class="mt-2 text-gray-400 text-sm">{{ emptyHint }}</p>
      </div>
    </div>
    <div v-else class="log-body">
      <div v-for="row in rendered" :key="row.entry.id" class="log-row">
        <span v-if="showLineNumbers" class="ln">{{ row.lineNo }}</span>
        <span class="line">
          <span
            v-for="(token, index) in row.tokens"
            :key="index"
            :class="tokenClass(token.cls)"
          >{{ token.text }}</span>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, ref, watch } from 'vue'
import { RiFileTextLine } from '@remixicon/vue'
import { logsStore } from '@/stores/logs'
import { compileSearch, tokenizeLogEntry, type LogTokenClass } from '@/utils/logHighlight'

const { t } = useI18n()

const containerRef = ref<HTMLElement | null>(null)
const stickToBottom = ref(true)

const searchRegex = computed(() =>
  compileSearch(logsStore.filters.value.query, {
    caseSensitive: logsStore.filters.value.caseSensitive,
    regex: logsStore.filters.value.useRegex
  })
)

const rendered = computed(() =>
  logsStore.entries.value.map((entry, index) => ({
    entry,
    lineNo: index + 1,
    tokens: tokenizeLogEntry(entry, searchRegex.value)
  }))
)

const showLineNumbers = logsStore.showLineNumbers

watch(
  () => logsStore.entries.value.length,
  () => {
    if (!stickToBottom.value) return
    void nextTick(() => {
      const element = containerRef.value
      if (element) element.scrollTop = element.scrollHeight
    })
  }
)

function onScroll(): void {
  const element = containerRef.value
  if (!element) return
  stickToBottom.value = element.scrollHeight - element.scrollTop - element.clientHeight < 40
}

const notice = computed(() => {
  const parts: string[] = []
  if (logsStore.truncated.value) parts.push(t('log.view.truncated'))
  if (logsStore.dropped.value > 0) parts.push(t('log.view.dropped', { count: logsStore.dropped.value }))
  if (logsStore.trimmedCount.value > 0) parts.push(t('log.view.trimmed', { count: logsStore.trimmedCount.value }))
  return parts.join('；')
})

const emptyHint = computed(() => {
  if (logsStore.lastError.value) return t('log.view.loadFailed', { message: logsStore.lastError.value })
  return logsStore.recording.value ? t('log.view.emptyRecording') : t('log.view.emptyNotRecording')
})

function tokenClass(cls: LogTokenClass): string {
  return `tok-${cls}`
}
</script>

<style scoped>
.log-view {
  @apply flex-1 min-h-0 overflow-auto bg-white;
}
.notice {
  @apply sticky top-0 z-10 px-2 py-0.5 text-xs text-warning-700 bg-warning-50
         border-b border-warning-200;
}
.empty {
  @apply min-h-full flex items-center justify-center;
}
.log-body {
  @apply min-w-max font-mono text-xs leading-5 pb-2;
}
.log-row {
  @apply flex px-2 hover:bg-gray-50;
}
.ln {
  @apply select-none shrink-0 w-10 pr-2 text-right text-gray-300;
}
.line {
  @apply whitespace-pre;
}
.tok-time { @apply text-gray-400; }
.tok-level-error { @apply text-danger-600 font-semibold; }
.tok-level-warn { @apply text-warning-600 font-semibold; }
.tok-level-info { @apply text-primary-600; }
.tok-level-debug { @apply text-gray-500; }
.tok-level-trace { @apply text-gray-400; }
.tok-target { @apply text-cyan-700; }
.tok-msg-num { @apply text-emerald-700; }
.tok-msg-url { @apply text-blue-600 underline decoration-dotted; }
.tok-msg-quote { @apply text-amber-700; }
.tok-hit { @apply bg-warning-200 rounded-sm; }
</style>
