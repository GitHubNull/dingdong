<template>
  <div class="expression-editor">
    <div v-for="(item, index) in items" :key="index" class="intr-rule-row">
      <input
        class="intr-field-input flex-1"
        :placeholder="t('intruder.setExprList.placeholder')"
        :value="item"
        :disabled="running"
        @input="updateItem(index, $event)"
      />
      <button type="button" class="intr-mini-btn" :disabled="running" @click="removeItem(index)">
        <RiDeleteBinLine size="12" />
      </button>
    </div>
    <div class="expr-ops">
      <button type="button" class="intr-mini-btn" :disabled="running" @click="paste">
        <RiClipboardLine size="12" />{{ t('intruder.setExprList.paste') }}
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="load">
        <RiFolderOpenLine size="12" />{{ t('common.import') }}…
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="emit('update:items', [])">
        {{ t('common.clear') }}
      </button>
      <button type="button" class="intr-mini-btn" :disabled="running" @click="addItem">
        <RiAddLine size="12" />{{ t('common.add') }}
      </button>
    </div>
    <div class="intr-rule-row">
      <span class="intr-section-desc">{{ t('intruder.setExprList.matchType') }}</span>
      <label class="intr-field-label">
        <input
          type="radio"
          :checked="matchType === 'simpleString'"
          :disabled="running"
          @change="$emit('update:matchType', 'simpleString')"
        />
        {{ t('intruder.setExprList.simpleString') }}
      </label>
      <label class="intr-field-label">
        <input
          type="radio"
          :checked="matchType === 'regex'"
          :disabled="running"
          @change="$emit('update:matchType', 'regex')"
        />
        {{ t('intruder.setExprList.regex') }}
      </label>
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="caseSensitive"
          :disabled="running"
          @change="$emit('update:caseSensitive', ($event.target as HTMLInputElement).checked)"
        />
        {{ t('intruder.setExprList.caseSensitive') }}
      </label>
    </div>
    <div v-if="error" class="intr-hint">{{ error }}</div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { ref } from 'vue'
import { RiAddLine, RiClipboardLine, RiDeleteBinLine, RiFolderOpenLine } from '@remixicon/vue'

import type { MatchKind } from '@/services/api'
import { ipcApiService } from '@/services/api'

interface Props {
  items: string[]
  matchType: MatchKind
  caseSensitive: boolean
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:items': [value: string[]]
  'update:matchType': [value: MatchKind]
  'update:caseSensitive': [value: boolean]
}>()

const error = ref('')

function addItem() {
  emit('update:items', [...props.items, ''])
}

function updateItem(index: number, event: Event) {
  const next = props.items.slice()
  next[index] = (event.target as HTMLInputElement).value
  emit('update:items', next)
}

function removeItem(index: number) {
  emit('update:items', props.items.filter((_, i) => i !== index))
}

function appendLines(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) {
    error.value = t('intruder.setExprList.noLines')
    return
  }
  error.value = ''
  emit('update:items', [...props.items, ...lines])
}

async function paste() {
  try {
    const text = await ipcApiService.readClipboardText()
    appendLines(text)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}

async function load() {
  try {
    const path = await ipcApiService.openFileDialog([{ name: t('intruder.setExprList.fileFilterName'), extensions: ['txt', 'lst', 'csv'] }])
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    appendLines(atob(base64))
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  }
}
</script>

<style src="./intruder-settings.css"></style>

<style scoped>
.expression-editor {
  @apply flex flex-col gap-1.5;
}

.expr-ops {
  @apply flex items-center gap-1;
}
</style>
