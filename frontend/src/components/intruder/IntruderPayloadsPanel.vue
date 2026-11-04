<template>
  <div class="payloads-panel">
    <div class="panel-header">
      <span class="panel-title"><RiListCheck2 size="16" class="mr-1" />Payloads</span>
      <span class="total-estimate">预计请求 {{ estimatedTotal.toLocaleString() }} 次</span>
    </div>

    <div class="set-tabs">
      <button
        v-for="index in setCount"
        :key="index"
        type="button"
        class="set-tab"
        :class="{ active: activeTab === index - 1 }"
        @click="activeTab = index - 1"
      >
        集 {{ index }}
      </button>
    </div>

    <div v-if="currentSet" class="set-body">
      <div class="field-row">
        <label class="field-label">Payload position</label>
        <span class="position-label">{{ positionLabel }}</span>
      </div>

      <div class="field-row">
        <label class="field-label">类型</label>
        <select class="field-input" :value="currentSet.kind" :disabled="running" @change="changeKind">
          <option value="simpleList">Simple list（简单列表）</option>
          <option value="numbers">Numbers（数字范围）</option>
          <option value="dates">Dates（日期范围）</option>
          <option value="bruteForcer">Brute forcer（暴力枚举）</option>
          <option value="nullPayloads">Null payloads（空值）</option>
          <option value="caseModification">Case modification（大小写变换）</option>
          <option value="characterSubstitution">Character substitution（字符替换）</option>
        </select>
        <span class="set-size" :class="{ 'text-red-500': setSize > MAX_PAYLOAD_SET_SIZE }">
          {{ setSize.toLocaleString() }} 条
        </span>
      </div>

      <PayloadListOps
        v-if="hasItems"
        :items="items"
        :running="running"
        @update:items="updateItems"
      />

      <IntruderPayloadKindForm
        :kind="currentSet.kind"
        :config="currentSet.config"
        :disabled="running"
        @update:config="updateConfig"
      />

      <div class="processing-block">
        <div class="processing-header">
          <span class="field-label">Payload processing（顺序执行）</span>
          <button type="button" class="mini-btn" :disabled="running" @click="addRule">
            <RiAddLine size="12" />添加
          </button>
        </div>
        <PayloadProcessingList
          :rules="currentSet.processing"
          :running="running"
          @update:rules="updateProcessing"
        />
      </div>

      <div class="encoding-block">
        <label class="field-label">
          <input
            type="checkbox"
            :checked="encodingEnabled"
            :disabled="running"
            @change="toggleEncoding"
          />
          Payload encoding：URL-encode these characters
        </label>
        <input
          v-if="encodingEnabled"
          class="field-input encoding-input"
          :value="currentSet.urlEncodeChars ?? DEFAULT_URL_ENCODE_CHARS"
          :disabled="running"
          placeholder="字符集"
          @input="updateEncoding"
        />
      </div>

      <div class="preview-block">
        <div class="field-label">预览（前 {{ preview.items.length }} 条）</div>
        <pre class="preview-list">{{ previewText }}</pre>
      </div>
    </div>

    <div v-else class="empty-hint">当前攻击类型需要 {{ setCount }} 个位置标记</div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RiAddLine, RiListCheck2 } from '@remixicon/vue'

import type {
  AttackType,
  PayloadKind,
  PayloadSetConfig,
  ProcessingRuleType
} from '@/services/api'
import { DEFAULT_URL_ENCODE_CHARS, MAX_PAYLOAD_SET_SIZE, variantCount } from '@/services/api'

import IntruderPayloadKindForm from './IntruderPayloadKindForm.vue'
import PayloadListOps from './PayloadListOps.vue'
import PayloadProcessingList from './PayloadProcessingList.vue'
import { applyProcessing, applyUrlEncoding, estimateSetSize, previewSet } from './payloadGenerators'

interface Props {
  sets: PayloadSetConfig[]
  setCount: number
  positionCount: number
  attackType: AttackType
  positionLabels: string[]
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:sets': [value: PayloadSetConfig[]]
}>()

const activeTab = ref(0)

watch(
  () => props.setCount,
  (count) => {
    if (activeTab.value >= count) activeTab.value = Math.max(0, count - 1)
  }
)

const currentSet = computed(() => props.sets[activeTab.value] ?? null)

const setSize = computed(() => (currentSet.value ? estimateSetSize(currentSet.value) : 0))

const estimatedTotal = computed(() =>
  variantCount(props.attackType, props.positionCount, props.sets.map(estimateSetSize))
)

const encodingEnabled = computed(() => currentSet.value?.urlEncodeChars !== undefined)

const hasItems = computed(
  () =>
    currentSet.value?.kind === 'simpleList' ||
    currentSet.value?.kind === 'caseModification' ||
    currentSet.value?.kind === 'characterSubstitution'
)

const items = computed(() => {
  const value = currentSet.value?.config.items
  return Array.isArray(value) ? (value as string[]) : []
})

const positionLabel = computed(() => {
  if (props.attackType === 'sniper' || props.attackType === 'batteringRam') {
    const count = props.positionLabels.length
    return count ? `全部 ${count} 个 §位置（${props.positionLabels.join('、')}）` : '无 §位置'
  }
  const label = props.positionLabels[activeTab.value]
  return label ? `§${label}§` : '无对应 §位置'
})

const preview = computed(() =>
  currentSet.value ? previewSet(currentSet.value) : { items: [], total: 0, truncated: false }
)

const previewText = computed(() => {
  const set = currentSet.value
  if (!set) return ''
  const lines = preview.value.items.map((item) =>
    applyUrlEncoding(applyProcessing(item, set.processing), set.urlEncodeChars)
  )
  if (preview.value.truncated) lines.push(`… 共 ${preview.value.total.toLocaleString()} 条`)
  return lines.join('\n') || '（无 payload）'
})

function replaceSet(index: number, set: PayloadSetConfig) {
  const next = props.sets.slice()
  next[index] = set
  emit('update:sets', next)
}

function changeKind(event: Event) {
  if (!currentSet.value) return
  const kind = (event.target as HTMLSelectElement).value as PayloadKind
  replaceSet(activeTab.value, {
    ...currentSet.value,
    kind,
    config: defaultConfig(kind)
  })
}

function defaultConfig(kind: PayloadKind): Record<string, unknown> {
  switch (kind) {
    case 'simpleList':
      return { items: ['test'] }
    case 'numbers':
      return { from: 0, to: 100, step: 1, format: 'decimal' }
    case 'dates':
      return { from: '2026-01-01', to: '2026-01-31', stepAmount: 1, stepUnit: 'days', format: '%Y-%m-%d' }
    case 'bruteForcer':
      return { charset: 'abcdefghijklmnopqrstuvwxyz', minLength: 1, maxLength: 2 }
    case 'nullPayloads':
      return { count: 1 }
    case 'caseModification':
      return { items: ['admin'], mode: 'lower' }
    case 'characterSubstitution':
      return { items: ['password'], pairs: [['a', '4'], ['e', '3']] }
  }
}

function updateConfig(config: Record<string, unknown>) {
  if (currentSet.value) replaceSet(activeTab.value, { ...currentSet.value, config })
}

function updateItems(value: string[]) {
  if (currentSet.value) updateConfig({ ...currentSet.value.config, items: value })
}

function addRule() {
  if (!currentSet.value) return
  replaceSet(activeTab.value, {
    ...currentSet.value,
    processing: [...currentSet.value.processing, { type: 'prefix' as ProcessingRuleType, args: [''] }]
  })
}

function updateProcessing(processing: PayloadSetConfig['processing']) {
  if (currentSet.value) replaceSet(activeTab.value, { ...currentSet.value, processing })
}

function toggleEncoding(event: Event) {
  if (!currentSet.value) return
  const enabled = (event.target as HTMLInputElement).checked
  replaceSet(activeTab.value, {
    ...currentSet.value,
    urlEncodeChars: enabled ? DEFAULT_URL_ENCODE_CHARS : undefined
  })
}

function updateEncoding(event: Event) {
  if (!currentSet.value) return
  replaceSet(activeTab.value, {
    ...currentSet.value,
    urlEncodeChars: (event.target as HTMLInputElement).value
  })
}
</script>

<style scoped>
.payloads-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center justify-between px-2 py-1.5 border-b border-gray-200 bg-gray-50;
}

.panel-title {
  @apply flex items-center text-xs font-semibold text-gray-700;
}

.total-estimate {
  @apply text-xs text-gray-500;
}

.set-tabs {
  @apply flex items-center gap-1 px-2 pt-1.5;
}

.set-tab {
  @apply text-xs px-2 py-1 rounded-t border border-b-0 border-gray-300 bg-gray-100 text-gray-500;
}

.set-tab.active {
  @apply bg-white text-blue-600 font-semibold;
}

.set-body {
  @apply flex-1 min-h-0 overflow-auto flex flex-col gap-2 px-2 py-2 border-t border-gray-200;
}

.field-row {
  @apply flex items-center gap-2;
}

.field-label {
  @apply text-xs text-gray-500 whitespace-nowrap flex items-center gap-1.5;
}

.field-input {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700;
}

.position-label {
  @apply text-xs text-blue-600 font-mono truncate;
}

.set-size {
  @apply text-xs text-gray-400 ml-auto;
}

.processing-block {
  @apply flex flex-col gap-1;
}

.processing-header {
  @apply flex items-center justify-between;
}

.encoding-block {
  @apply flex flex-col gap-1;
}

.encoding-input {
  @apply font-mono w-full;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}

.preview-block {
  @apply flex flex-col gap-1 min-h-0;
}

.preview-list {
  @apply text-xs font-mono bg-gray-50 border border-gray-200 rounded p-1.5 m-0
         overflow-auto whitespace-pre-wrap break-all;
  max-height: 120px;
}

.empty-hint {
  @apply flex-1 flex items-center justify-center text-xs text-gray-400;
}
</style>
