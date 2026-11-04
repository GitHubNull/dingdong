<template>
  <div class="kind-form">
    <div v-if="kind === 'simpleList' || kind === 'caseModification'" class="field">
      <label class="field-label">列表（每行一条）</label>
      <textarea
        class="field-textarea"
        rows="4"
        :value="lineItems"
        :disabled="disabled"
        @input="updateLineItems"
      ></textarea>
    </div>

    <div v-if="kind === 'caseModification'" class="field-row">
      <label class="field-label">方式</label>
      <select class="field-input" :value="str('mode', 'lower')" :disabled="disabled" @change="set('mode', ($event.target as HTMLSelectElement).value)">
        <option value="lower">转小写</option>
        <option value="upper">转大写</option>
        <option value="properName">词首大写</option>
        <option value="alternateCase">交替大小写</option>
      </select>
    </div>

    <div v-if="kind === 'characterSubstitution'" class="field">
      <label class="field-label">替换对（每行 原字符:新字符）</label>
      <textarea
        class="field-textarea"
        rows="3"
        :value="pairsText"
        :disabled="disabled"
        @input="updatePairs"
      ></textarea>
    </div>

    <template v-if="kind === 'numbers'">
      <div class="field-grid">
        <label class="field-label">从 <input class="field-input w-20" type="number" :value="num('from', 0)" :disabled="disabled" @input="setNum('from', $event)" /></label>
        <label class="field-label">到 <input class="field-input w-20" type="number" :value="num('to', 100)" :disabled="disabled" @input="setNum('to', $event)" /></label>
        <label class="field-label">步进 <input class="field-input w-16" type="number" :value="num('step', 1)" :disabled="disabled" @input="setNum('step', $event)" /></label>
        <label class="field-label">格式
          <select class="field-input" :value="str('format', 'decimal')" :disabled="disabled" @change="set('format', ($event.target as HTMLSelectElement).value)">
            <option value="decimal">十进制</option>
            <option value="hex">十六进制</option>
          </select>
        </label>
      </div>
    </template>

    <template v-if="kind === 'dates'">
      <div class="field-grid">
        <label class="field-label">从 <input class="field-input w-32" :value="str('from', '')" placeholder="2026-01-01" :disabled="disabled" @input="set('from', ($event.target as HTMLInputElement).value)" /></label>
        <label class="field-label">到 <input class="field-input w-32" :value="str('to', '')" placeholder="2026-12-31" :disabled="disabled" @input="set('to', ($event.target as HTMLInputElement).value)" /></label>
        <label class="field-label">步进 <input class="field-input w-14" type="number" :value="num('stepAmount', 1)" :disabled="disabled" @input="setNum('stepAmount', $event)" /></label>
        <label class="field-label">单位
          <select class="field-input" :value="str('stepUnit', 'days')" :disabled="disabled" @change="set('stepUnit', ($event.target as HTMLSelectElement).value)">
            <option value="minutes">分钟</option>
            <option value="hours">小时</option>
            <option value="days">天</option>
          </select>
        </label>
      </div>
      <div class="field-row">
        <label class="field-label">格式 <input class="field-input w-32" :value="str('format', '%Y-%m-%d')" :disabled="disabled" @input="set('format', ($event.target as HTMLInputElement).value)" /></label>
      </div>
    </template>

    <template v-if="kind === 'bruteForcer'">
      <div class="field-row">
        <label class="field-label">字符集 <input class="field-input flex-1" :value="str('charset', 'abcdefghijklmnopqrstuvwxyz')" :disabled="disabled" @input="set('charset', ($event.target as HTMLInputElement).value)" /></label>
      </div>
      <div class="field-grid">
        <label class="field-label">最短 <input class="field-input w-14" type="number" min="1" :value="num('minLength', 1)" :disabled="disabled" @input="setNum('minLength', $event)" /></label>
        <label class="field-label">最长 <input class="field-input w-14" type="number" min="1" :value="num('maxLength', 2)" :disabled="disabled" @input="setNum('maxLength', $event)" /></label>
      </div>
    </template>

    <div v-if="kind === 'nullPayloads'" class="field-row">
      <label class="field-label">次数 <input class="field-input w-20" type="number" min="1" :value="num('count', 1)" :disabled="disabled" @input="setNum('count', $event)" /></label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { PayloadKind } from '@/services/api'

interface Props {
  kind: PayloadKind
  config: Record<string, unknown>
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false
})

const emit = defineEmits<{
  'update:config': [value: Record<string, unknown>]
}>()

const str = (key: string, fallback: string) =>
  typeof props.config[key] === 'string' ? (props.config[key] as string) : fallback
const num = (key: string, fallback: number) =>
  typeof props.config[key] === 'number' ? (props.config[key] as number) : fallback

function set(key: string, value: unknown) {
  emit('update:config', { ...props.config, [key]: value })
}

function setNum(key: string, event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) set(key, value)
}

const lineItems = computed(() => {
  const value = props.config.items
  return Array.isArray(value) ? (value as string[]).join('\n') : ''
})

function updateLineItems(event: Event) {
  const lines = (event.target as HTMLTextAreaElement).value
    .split('\n')
    .filter((line, index, all) => line.trim() !== '' || index === all.length - 1)
  set('items', lines.map((line) => line.trim()).filter((line) => line !== ''))
}

const pairsText = computed(() => {
  const value = props.config.pairs
  if (!Array.isArray(value)) return ''
  return (value as Array<[string, string]>)
    .map((pair) => `${pair[0]}:${pair[1]}`)
    .join('\n')
})

function updatePairs(event: Event) {
  const pairs = (event.target as HTMLTextAreaElement).value
    .split('\n')
    .map((line) => line.split(':'))
    .filter((parts) => parts.length === 2 && parts[0] !== '')
    .map((parts) => [parts[0], parts[1]] as [string, string])
  set('pairs', pairs)
}
</script>

<style scoped>
.kind-form {
  @apply flex flex-col gap-2;
}

.field {
  @apply flex flex-col gap-1;
}

.field-row {
  @apply flex items-center gap-2;
}

.field-grid {
  @apply flex items-center gap-3 flex-wrap;
}

.field-label {
  @apply text-xs text-gray-500 flex items-center gap-1 whitespace-nowrap;
}

.field-input {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700;
}

.field-textarea {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700 font-mono resize-y;
}
</style>
