<template>
  <div class="toolbar">
    <!-- 第一行：录制控制 + 搜索 -->
    <div class="toolbar-row">
      <div class="flex items-center gap-1.5">
        <GSwitch
          :model-value="logsStore.recording.value"
          size="small"
          @update:model-value="toggleRecording"
        />
        <span class="text-xs font-medium" :class="logsStore.recording.value ? 'text-danger-600' : 'text-gray-600'">
          {{ t('log.toolbar.record') }}
        </span>
        <GSelect
          v-model="durationModel"
          size="small"
          class="w-24"
          :options="durationOptions"
          :disabled="logsStore.recording.value"
        />
        <span v-if="countdown" class="countdown">{{ countdown }}</span>
      </div>

      <span class="divider" />

      <div class="flex items-center gap-1.5">
        <GSwitch
          :model-value="logsStore.live.value"
          size="small"
          @update:model-value="logsStore.setLive"
        />
        <span class="text-xs text-gray-600">{{ t('log.toolbar.live') }}</span>
      </div>

      <GSearchInput
        :model-value="logsStore.filters.value.query"
        size="sm"
        :placeholder="t('log.toolbar.searchPlaceholder')"
        class="flex-1 min-w-0"
        @update:model-value="onQueryInput"
        @update:search-options="onSearchOptions"
        @search="onSearch"
      />
    </div>

    <!-- 第二行：过滤 + 视图控制 + 操作 -->
    <div class="toolbar-row">
      <div class="flex items-center gap-1">
        <button
          v-for="level in levels"
          :key="level.name"
          type="button"
          class="level-chip"
          :class="{ active: isLevelActive(level.name) }"
          @click="toggleLevel(level.name)"
        >
          <span class="dot" :style="{ backgroundColor: level.color }" />
          {{ level.name }}
        </button>
      </div>

      <LogTimeRangePopover />

      <span class="flex-1" />

      <div class="flex items-center gap-1.5">
        <GSwitch
          :model-value="logsStore.showLineNumbers.value"
          size="small"
          @update:model-value="logsStore.setShowLineNumbers"
        />
        <span class="text-xs text-gray-600">{{ t('log.toolbar.lineNumbers') }}</span>
      </div>

      <button type="button" class="tool-btn" :title="t('log.toolbar.refresh')" @click="logsStore.refresh()">
        <DdRefresh class="w-3.5 h-3.5" />
      </button>

      <GDropdown placement="bottom-end">
        <template #trigger>
          <button type="button" class="tool-btn" :title="t('log.toolbar.exportTitle')" :disabled="exporting">
            <DdDownload class="w-3.5 h-3.5" />
            <span class="text-xs">{{ t('log.toolbar.export') }}</span>
          </button>
        </template>
        <GDropdownItem :disabled="exporting" @click="exportLogs('log')">{{ t('log.toolbar.exportLog') }}</GDropdownItem>
        <GDropdownItem :disabled="exporting" @click="exportLogs('csv')">{{ t('log.toolbar.exportCsv') }}</GDropdownItem>
      </GDropdown>

      <button
        type="button"
        class="tool-btn danger"
        :class="{ confirming: clearConfirming }"
        :title="clearConfirming ? t('log.toolbar.clearConfirmTitle') : t('log.toolbar.clearTitle')"
        @click="onClear"
      >
        <DdDelete class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { DdDelete, DdDownload, DdRefresh } from '@/components/ui/icon/ddCompatIcons'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'

const { t } = useI18n()
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import GDropdown from 'dingdong-ui/components/feedback/GDropdown.vue'
import GDropdownItem from 'dingdong-ui/components/feedback/GDropdownItem.vue'
import { logsStore } from '@/stores/logs'
import { useLogExport } from './composables/useLogExport'
import LogTimeRangePopover from './LogTimeRangePopover.vue'

const DURATION_STORAGE_KEY = 'dingdong_log_recording_duration'

const levels = [
  { name: 'ERROR', color: 'rgb(var(--c-red-600))' },
  { name: 'WARN', color: 'rgb(var(--c-amber-600))' },
  { name: 'INFO', color: 'rgb(var(--c-blue-600))' },
  { name: 'DEBUG', color: 'rgb(var(--c-slate-500))' },
  { name: 'TRACE', color: 'rgb(var(--c-gray-400))' }
]

const durationOptions = [
  { value: 0, label: t('log.toolbar.durationUnlimited') },
  { value: 5, label: t('log.toolbar.durationMin', { n: 5 }) },
  { value: 10, label: t('log.toolbar.durationMin', { n: 10 }) },
  { value: 30, label: t('log.toolbar.durationMin', { n: 30 }) },
  { value: 60, label: t('log.toolbar.durationMin', { n: 60 }) }
]

function loadDuration(): number {
  try {
    const raw = Number(localStorage.getItem(DURATION_STORAGE_KEY))
    return durationOptions.some((option) => option.value === raw) ? raw : 10
  } catch {
    return 10
  }
}

const durationMinutes = ref(loadDuration())
const durationModel = computed({
  get: () => durationMinutes.value,
  set: (value: number | string) => {
    durationMinutes.value = Number(value)
    try {
      localStorage.setItem(DURATION_STORAGE_KEY, String(durationMinutes.value))
    } catch {
      // 忽略持久化失败
    }
  }
})

const { exporting, exportLogs } = useLogExport()

const countdown = computed(() => {
  const remaining = logsStore.remainingMs.value
  if (!logsStore.recording.value || remaining === null) return ''
  const total = Math.max(0, Math.floor(remaining / 1000))
  const minutes = String(Math.floor(total / 60)).padStart(2, '0')
  const seconds = String(total % 60).padStart(2, '0')
  return `${minutes}:${seconds}`
})

async function toggleRecording(value: boolean): Promise<void> {
  try {
    await logsStore.setRecording(value, value ? durationMinutes.value : null)
  } catch (error) {
    logsStore.lastError.value = error instanceof Error ? error.message : String(error)
  }
}

function onQueryInput(value: string): void {
  logsStore.setFilters({ query: value })
}

function onSearchOptions(options: { regex: boolean; caseSensitive: boolean }): void {
  logsStore.setFilters({ useRegex: options.regex, caseSensitive: options.caseSensitive })
}

function onSearch(value: string, options: { regex: boolean; caseSensitive: boolean }): void {
  logsStore.setFilters({ query: value, useRegex: options.regex, caseSensitive: options.caseSensitive })
}

function isLevelActive(name: string): boolean {
  return logsStore.filters.value.levels.includes(name)
}

function toggleLevel(name: string): void {
  const active = logsStore.filters.value.levels
  const next = active.includes(name) ? active.filter((level) => level !== name) : [...active, name]
  logsStore.setFilters({ levels: next })
}

const clearConfirming = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

async function onClear(): Promise<void> {
  if (!clearConfirming.value) {
    clearConfirming.value = true
    clearTimer = setTimeout(() => {
      clearConfirming.value = false
    }, 3000)
    return
  }
  if (clearTimer) clearTimeout(clearTimer)
  clearConfirming.value = false
  try {
    await logsStore.clearLogs()
  } catch (error) {
    logsStore.lastError.value = error instanceof Error ? error.message : String(error)
  }
}
</script>

<style scoped>
.toolbar {
  @apply border-b border-gray-200 bg-white shrink-0;
}
.toolbar-row {
  @apply flex items-center gap-2 px-2 py-1;
}
.divider {
  @apply w-px h-4 bg-gray-200;
}
.countdown {
  @apply text-xs font-mono text-danger-600 tabular-nums;
}
.level-chip {
  @apply inline-flex items-center gap-1 px-1.5 h-6 text-xs rounded border border-gray-200
         text-gray-500 bg-white hover:border-gray-300 transition-colors;
}
.level-chip.active {
  @apply border-primary-500 text-primary-700 bg-primary-50;
}
.level-chip .dot {
  @apply w-1.5 h-1.5 rounded-full;
}
.tool-btn {
  @apply inline-flex items-center gap-1 px-1.5 h-6 text-xs rounded-md border border-gray-300
         text-gray-600 bg-white hover:border-gray-400 transition-colors;
}
.tool-btn:disabled {
  @apply opacity-50 cursor-not-allowed;
}
.tool-btn.danger {
  @apply text-gray-600 hover:text-danger-600 hover:border-danger-400;
}
.tool-btn.danger.confirming {
  @apply text-danger-600 border-danger-500 bg-danger-50;
}
</style>
