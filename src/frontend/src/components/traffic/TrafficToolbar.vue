<template>
  <div class="traffic-toolbar">
    <div class="toolbar-row">
      <div class="flex items-center gap-1.5">
        <GSwitch
          :model-value="trafficStore.recording.value"
          size="small"
          :loading="recordingBusy"
          @update:model-value="toggleRecording"
        />
        <span class="text-xs font-medium" :class="trafficStore.recording.value ? 'text-danger-600' : 'text-gray-600'">
          {{ trafficStore.recording.value ? '录制中' : '已暂停' }}
        </span>
        <span class="divider" />
        <GButton variant="secondary" size="xs" @click="emit('open-capture-filter')">
          <template #icon><RiFilter3Line size="14" /></template>
          捕获过滤器
        </GButton>
      </div>

      <span class="flex-1" />

      <span class="text-xs text-gray-500">已记录 {{ trafficStore.total.value }} 条</span>
      <GButton
        variant="icon"
        size="xs"
        icon-only
        title="刷新列表"
        aria-label="刷新列表"
        :loading="trafficStore.loading.value"
        @click="refresh"
      >
        <template #icon><RiRefreshLine size="14" /></template>
      </GButton>
      <button
        type="button"
        class="tool-btn danger"
        :class="{ confirming: clearConfirming }"
        :disabled="trafficStore.total.value === 0"
        :title="clearConfirming ? '再次点击确认清空' : '清空流量日志（不影响 HTTP 历史）'"
        aria-label="清空流量日志"
        @click="clearTraffic"
      >
        <RiDeleteBinLine size="14" />
      </button>

      <span class="divider" />
      <ViewModeToggle :model-value="viewMode" @update:model-value="updateViewMode" />
    </div>

    <div v-if="errorText" class="error-line">{{ errorText }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RiDeleteBinLine, RiFilter3Line, RiRefreshLine } from '@remixicon/vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import ViewModeToggle from '@/components/common/ViewModeToggle.vue'
import { trafficStore } from '@/stores/traffic'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

const props = defineProps<{ viewMode: ViewMode }>()
const emit = defineEmits<{
  'update:viewMode': [mode: ViewMode]
  'open-capture-filter': []
}>()

const recordingBusy = ref(false)
const localError = ref('')
const errorText = computed(() => localError.value || trafficStore.error.value)

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function toggleRecording(value: boolean): Promise<void> {
  if (recordingBusy.value) return
  recordingBusy.value = true
  localError.value = ''
  try {
    await trafficStore.setRecording(value)
  } catch (error) {
    localError.value = messageOf(error)
  } finally {
    recordingBusy.value = false
  }
}

async function refresh(): Promise<void> {
  localError.value = ''
  try {
    await trafficStore.refresh()
  } catch (error) {
    localError.value = messageOf(error)
  }
}

const clearConfirming = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

async function clearTraffic(): Promise<void> {
  if (!clearConfirming.value) {
    clearConfirming.value = true
    clearTimer = setTimeout(() => {
      clearConfirming.value = false
    }, 3000)
    return
  }
  if (clearTimer) clearTimeout(clearTimer)
  clearConfirming.value = false
  localError.value = ''
  try {
    await trafficStore.clear()
  } catch (error) {
    localError.value = messageOf(error)
  }
}

function updateViewMode(mode: ViewMode): void {
  if (mode !== props.viewMode) emit('update:viewMode', mode)
}
</script>

<style scoped>
.traffic-toolbar {
  @apply border-b border-gray-200 bg-white shrink-0;
}
.toolbar-row {
  @apply flex items-center gap-2 px-2 py-1;
}
.divider {
  @apply w-px h-4 bg-gray-200;
}
.tool-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded border border-transparent
         text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-40;
}
.tool-btn.danger:hover {
  @apply bg-red-50 text-red-600;
}
.tool-btn.confirming {
  @apply border-red-300 bg-red-50 text-red-600;
}
.error-line {
  @apply border-t border-red-100 bg-red-50 px-2 py-1 text-xs text-red-700 whitespace-pre-wrap break-words;
}
</style>
