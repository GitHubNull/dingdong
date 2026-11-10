<template>
  <div class="shortcut-recorder" @focusout="cancelByBlur">
    <template v-if="recording">
      <div ref="recordingBox" class="recorder-box recorder-box--recording" tabindex="-1">
        {{ t('settings.shortcuts.recorder.recording') }}
      </div>
    </template>
    <template v-else>
      <button
        type="button"
        class="recorder-box"
        :class="{ 'recorder-box--bound': !!combo, 'recorder-box--conflict': conflict }"
        :title="t('settings.shortcuts.recorder.clickToRecord')"
        @click="start"
      >
        {{ combo ? displayCombo(combo) : t('settings.shortcuts.recorder.unbound') }}
      </button>
      <button
        v-if="combo"
        type="button"
        class="recorder-clear"
        :title="t('settings.shortcuts.recorder.clear')"
        :aria-label="t('settings.shortcuts.recorder.clear')"
        @click.stop="clear"
      >
        ×
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { shortcutsStore } from '@/stores/shortcuts'
import { displayCombo, eventToCombo, validateCombo } from '@/utils/shortcutCombo'

defineProps<{
  /** canonical 组合键；空串表示未绑定。 */
  combo: string
  conflict?: boolean
}>()

const emit = defineEmits<{
  record: [combo: string]
}>()

const { t } = useI18n()
const recording = ref(false)
const recordingBox = ref<HTMLElement | null>(null)

function isBareClearKey(event: KeyboardEvent): boolean {
  const clearCodes = ['Backspace', 'Delete']
  return (
    clearCodes.includes(event.code) &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.shiftKey
  )
}

function handleKeyDown(event: KeyboardEvent): void {
  event.preventDefault()
  event.stopPropagation()
  if (event.key === 'Escape') {
    stop()
    return
  }
  if (isBareClearKey(event)) {
    stop()
    emit('record', '')
    return
  }
  const raw = eventToCombo(event)
  if (!raw) return
  const valid = validateCombo(raw)
  if (!valid) return
  stop()
  emit('record', valid)
}

async function start(): Promise<void> {
  if (recording.value) return
  recording.value = true
  shortcutsStore.recordingActive.value = true
  document.addEventListener('keydown', handleKeyDown, true)
  await nextTick()
  recordingBox.value?.focus()
}

function stop(): void {
  document.removeEventListener('keydown', handleKeyDown, true)
  shortcutsStore.recordingActive.value = false
  recording.value = false
}

function cancelByBlur(event: FocusEvent): void {
  if (!recording.value) return
  const next = event.relatedTarget
  const current = event.currentTarget
  if (next instanceof Node && current instanceof Node && current.contains(next)) return
  stop()
}

function clear(): void {
  emit('record', '')
}

onBeforeUnmount(stop)
</script>

<style scoped>
.shortcut-recorder {
  @apply flex items-center gap-1;
}
.recorder-box {
  @apply min-w-[120px] h-7 px-2.5 rounded border text-xs text-center cursor-pointer
    bg-white border-gray-300 text-gray-400 hover:border-gray-400
    focus:outline-none focus:ring-1 focus:ring-blue-400;
}
.recorder-box--bound {
  @apply text-gray-800 font-medium border-gray-400;
}
.recorder-box--conflict {
  @apply border-red-400 text-red-600 bg-red-50;
}
.recorder-box--recording {
  @apply border-blue-400 text-blue-600 bg-blue-50 cursor-wait;
}
.recorder-clear {
  @apply w-5 h-5 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 text-sm leading-none
    focus:outline-none;
}
</style>
