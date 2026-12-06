<template>
  <div class="list-ops">
    <button
      type="button"
      class="mini-btn"
      :title="t('intruder.payloadOps.addTitle')"
      :disabled="running"
      @click="emit('add')"
    >
      <RiAddLine size="12" />{{ t('intruder.payloadOps.add') }}
    </button>
    <button type="button" class="mini-btn" :title="t('intruder.payloadOps.pasteTitle')" :disabled="running" @click="paste">
      <RiClipboardLine size="12" />{{ t('intruder.payloadOps.paste') }}
    </button>
    <button type="button" class="mini-btn" :title="t('intruder.payloadOps.loadTitle')" :disabled="running" @click="load">
      <RiFolderOpenLine size="12" />{{ t('intruder.payloadOps.load') }}
    </button>
    <button
      type="button"
      class="mini-btn"
      :title="t('intruder.payloadOps.dedupTitle')"
      :disabled="running || items.length === 0"
      @click="dedup"
    >
      <RiFilterLine size="12" />{{ t('intruder.payloadOps.dedup') }}
    </button>
    <button
      type="button"
      class="mini-btn danger"
      :title="t('intruder.payloadOps.clearTitle')"
      :disabled="running || items.length === 0"
      @click="emit('update:items', [])"
    >
      <RiDeleteBinLine size="12" />{{ t('intruder.payloadOps.clear') }}
    </button>
    <span v-if="hint" class="ops-hint">{{ hint }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { ref } from 'vue'
import {
  RiAddLine,
  RiClipboardLine,
  RiDeleteBinLine,
  RiFilterLine,
  RiFolderOpenLine
} from '@remixicon/vue'

import { ipcApiService } from '@/services/api'

import { dedupeStrings } from './payloadGenerators'

interface Props {
  items: string[]
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:items': [value: string[]]
  add: []
}>()

const hint = ref('')

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

async function paste() {
  try {
    const text = await ipcApiService.readClipboardText()
    const lines = splitLines(text)
    if (!lines.length) {
      hint.value = t('intruder.payloadOps.clipboardEmpty')
      return
    }
    hint.value = ''
    emit('update:items', [...props.items, ...lines])
  } catch (cause) {
    hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}

async function load() {
  try {
    const path = await ipcApiService.openFileDialog([{ name: t('intruder.payloadOps.fileFilter'), extensions: ['txt', 'lst', 'csv'] }])
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    const lines = splitLines(atob(base64))
    if (!lines.length) {
      hint.value = t('intruder.payloadOps.fileEmpty')
      return
    }
    hint.value = ''
    emit('update:items', lines)
  } catch (cause) {
    hint.value = cause instanceof Error ? cause.message : String(cause)
  }
}

function dedup() {
  const deduped = dedupeStrings(props.items.filter((item) => item.trim() !== ''))
  hint.value = deduped.length === props.items.length ? t('intruder.payloadOps.noDup') : ''
  emit('update:items', deduped)
}

defineExpose({ paste, load })
</script>

<style scoped>
.list-ops {
  @apply flex items-center gap-1 flex-wrap;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}

.mini-btn.danger {
  @apply text-red-600 border-red-200 hover:bg-red-50;
}

.ops-hint {
  @apply text-xs text-amber-600;
}
</style>
