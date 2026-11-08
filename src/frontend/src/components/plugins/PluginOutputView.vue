<template>
  <div class="plugin-output">
    <div class="output-toolbar">
      <label class="follow-toggle">
        <input v-model="follow" type="checkbox" />
        <span>{{ t('plugins.output.follow') }}</span>
      </label>
      <GButton size="sm" variant="secondary" @click="emit('clear')">{{ t('plugins.output.clear') }}</GButton>
    </div>
    <div ref="listRef" class="output-list">
      <div v-if="entries.length === 0" class="output-empty">{{ t('plugins.output.empty') }}</div>
      <div
        v-for="entry in filtered"
        :key="entry.seq"
        class="output-line"
        :class="`level-${entry.level}`"
      >
        <span class="line-meta">{{ formatTime(entry.ts) }} [{{ entry.stream }}]</span>
        <span class="line-message">{{ entry.message }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, ref, watch } from 'vue'

import type { PluginLogEntry } from '@/services/api'
import { GButton } from '@/components/ui/basic'

const { t } = useI18n()

const props = defineProps<{
  entries: PluginLogEntry[]
  errorsOnly?: boolean
}>()

const emit = defineEmits<{ clear: [] }>()

const follow = ref(true)
const listRef = ref<HTMLElement>()

const filtered = computed(() =>
  props.errorsOnly
    ? props.entries.filter((entry) => entry.level === 'error' || entry.stream === 'stderr')
    : props.entries
)

watch(
  () => props.entries.length,
  async () => {
    if (!follow.value) return
    await nextTick()
    listRef.value?.scrollTo({ top: listRef.value.scrollHeight })
  }
)

function formatTime(ts: string): string {
  const time = new Date(ts)
  return Number.isNaN(time.getTime()) ? ts : time.toLocaleTimeString()
}
</script>

<style scoped>
.plugin-output {
  @apply flex h-full flex-col;
}

.output-toolbar {
  @apply flex items-center justify-between border-b border-gray-200 px-3 py-1.5;
}

.follow-toggle {
  @apply flex items-center gap-1.5 text-xs text-gray-600 select-none;
}

.output-list {
  @apply flex-1 overflow-y-auto bg-gray-50 px-3 py-2 font-mono text-xs leading-5;
}

.output-empty {
  @apply py-6 text-center text-gray-400;
}

.output-line {
  @apply flex gap-2 whitespace-pre-wrap break-all;
}

.output-line .line-meta {
  @apply flex-none text-gray-400;
}

.output-line.level-error .line-message {
  @apply text-red-600;
}
</style>
