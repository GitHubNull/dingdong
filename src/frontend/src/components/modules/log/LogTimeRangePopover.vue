<template>
  <div class="relative">
    <button
      type="button"
      class="range-btn"
      :class="{ active: hasRange }"
      @click="open = !open"
    >
      <DdClock class="w-3.5 h-3.5" />
      <span>{{ t('log.timeRange.title') }}</span>
      <span v-if="hasRange" class="ml-0.5 w-1.5 h-1.5 rounded-full bg-primary-500" />
    </button>
    <div v-if="open" class="popover" @click.stop>
      <div class="flex items-center gap-1.5">
        <input v-model="fromLocal" type="datetime-local" class="dt-input" />
        <span class="text-gray-400 text-xs">{{ t('log.timeRange.to') }}</span>
        <input v-model="toLocal" type="datetime-local" class="dt-input" />
      </div>
      <div class="flex items-center gap-1.5 mt-2">
        <button type="button" class="preset" @click="applyPreset(5 * 60_000)">{{ t('log.timeRange.preset5') }}</button>
        <button type="button" class="preset" @click="applyPreset(60 * 60_000)">{{ t('log.timeRange.preset1h') }}</button>
        <button type="button" class="preset" @click="applyPreset(24 * 60 * 60_000)">{{ t('log.timeRange.preset24h') }}</button>
        <button type="button" class="preset" @click="clear">{{ t('log.timeRange.all') }}</button>
      </div>
      <div class="flex justify-end gap-1.5 mt-2.5">
        <button type="button" class="action ghost" @click="open = false">{{ t('log.timeRange.cancel') }}</button>
        <button type="button" class="action primary" @click="apply">{{ t('log.timeRange.apply') }}</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { DdClock } from '@/components/ui/icon/ddCompatIcons'
import { logsStore } from '@/stores/logs'

const { t } = useI18n()

const open = ref(false)

const fromLocal = ref(toLocalInput(logsStore.filters.value.fromMs))
const toLocal = ref(toLocalInput(logsStore.filters.value.toMs))

const hasRange = computed(() => logsStore.filters.value.fromMs !== null || logsStore.filters.value.toMs !== null)

function toLocalInput(ms: number | null): string {
  if (ms === null) return ''
  const date = new Date(ms)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function applyPreset(durationMs: number): void {
  const now = Date.now()
  logsStore.setFilters({ fromMs: now - durationMs, toMs: now })
  open.value = false
}

function clear(): void {
  logsStore.setFilters({ fromMs: null, toMs: null })
  fromLocal.value = ''
  toLocal.value = ''
  open.value = false
}

function apply(): void {
  logsStore.setFilters({
    fromMs: fromLocal.value ? new Date(fromLocal.value).getTime() : null,
    toMs: toLocal.value ? new Date(toLocal.value).getTime() : null
  })
  open.value = false
}
</script>

<style scoped>
.range-btn {
  @apply inline-flex items-center gap-1 px-2 h-6 text-xs rounded-md border border-gray-300
         text-gray-600 bg-white hover:border-gray-400 transition-colors;
}
.range-btn.active {
  @apply border-primary-500 text-primary-600 bg-primary-50;
}
.popover {
  @apply absolute right-0 top-8 z-30 p-2.5 w-[22rem] bg-white border border-gray-200
         rounded-lg shadow-lg;
}
.dt-input {
  @apply flex-1 min-w-0 px-1.5 h-7 text-xs border border-gray-300 rounded-md
         focus:border-primary-500 focus:outline-none;
}
.preset {
  @apply px-1.5 h-6 text-xs rounded border border-gray-200 text-gray-600
         hover:border-primary-400 hover:text-primary-600 transition-colors;
}
.action {
  @apply px-2.5 h-7 text-xs rounded-md transition-colors;
}
.action.ghost {
  @apply border border-gray-300 text-gray-600 hover:bg-gray-50;
}
.action.primary {
  @apply bg-primary-600 text-on-accent hover:bg-primary-700;
}
</style>
