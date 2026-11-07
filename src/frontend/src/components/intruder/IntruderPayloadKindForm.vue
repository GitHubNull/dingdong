<template>
  <div class="kind-form">
    <p v-if="kind === 'simpleList'" class="hint">在下方列表中添加 payload；空行会被忽略。</p>
    <p v-else-if="kind === 'caseModification'" class="hint">对下方列表中的每个值做大小写变换，条数不变。</p>
    <p v-else-if="kind === 'characterSubstitution'" class="hint">
      基础值在下方列表编辑，替换对在其下方配置；每个值输出一条结果。
    </p>

    <template v-if="kind === 'numbers'">
      <div class="field-grid">
        <GInput label="从" size="sm" type="number" class="w-24" :model-value="String(num('from', 0))" :disabled="disabled" @update:model-value="setNum('from', $event)" />
        <GInput label="到" size="sm" type="number" class="w-24" :model-value="String(num('to', 100))" :disabled="disabled" @update:model-value="setNum('to', $event)" />
        <GInput label="步进" size="sm" type="number" class="w-20" :model-value="String(num('step', 1))" :disabled="disabled" @update:model-value="setNum('step', $event)" />
        <GSelect label="格式" size="small" class="w-28" :model-value="str('format', 'decimal')" :options="numberFormats" :disabled="disabled" @update:model-value="set('format', $event)" />
      </div>
      <p class="hint">生成 from..to（含端点）；步进不能为 0，方向须与起止一致。</p>
    </template>

    <template v-if="kind === 'dates'">
      <div class="field-grid">
        <GInput label="从" size="sm" class="w-32" placeholder="YYYY-MM-DD" :model-value="str('from', '')" :disabled="disabled" @update:model-value="set('from', $event)" />
        <GInput label="到" size="sm" class="w-32" placeholder="YYYY-MM-DD" :model-value="str('to', '')" :disabled="disabled" @update:model-value="set('to', $event)" />
        <GInput label="步进" size="sm" type="number" class="w-20" :model-value="String(num('stepAmount', 1))" :disabled="disabled" @update:model-value="setNum('stepAmount', $event)" />
        <GSelect label="单位" size="small" class="w-24" :model-value="str('stepUnit', 'days')" :options="dateUnits" :disabled="disabled" @update:model-value="set('stepUnit', $event)" />
        <GInput label="输出格式" size="sm" class="w-32" :model-value="str('format', '%Y-%m-%d')" :disabled="disabled" @update:model-value="set('format', $event)" />
      </div>
      <p class="hint">日期支持 YYYY-MM-DD；输出格式使用 strftime（如 %Y-%m-%d）。</p>
    </template>

    <template v-if="kind === 'bruteForcer'">
      <GInput label="字符集" size="sm" :model-value="str('charset', '')" :disabled="disabled" @update:model-value="set('charset', $event)" />
      <div class="field-grid">
        <GInput label="最短长度" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('minLength', 1))" :disabled="disabled" @update:model-value="setNum('minLength', $event)" />
        <GInput label="最长长度" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('maxLength', 2))" :disabled="disabled" @update:model-value="setNum('maxLength', $event)" />
      </div>
      <p class="hint">按字符集穷举指定长度范围；总条数受单集上限 {{ MAX_PAYLOAD_SET_SIZE.toLocaleString() }} 条约束。</p>
    </template>

    <template v-if="kind === 'nullPayloads'">
      <div class="field-grid">
        <GInput label="次数" size="sm" type="number" :min="1" class="w-24" :model-value="String(num('count', 1))" :disabled="disabled" @update:model-value="setNum('count', $event)" />
      </div>
      <p class="hint">重复发送空 payload 指定次数（用于检测空值处理）。</p>
    </template>

    <template v-if="kind === 'caseModification'">
      <GSelect label="变换方式" size="small" class="w-44" :model-value="str('mode', 'lower')" :options="caseModes" :disabled="disabled" @update:model-value="set('mode', $event)" />
    </template>

    <p v-if="warning" class="warning">{{ warning }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { PayloadKind } from '@/services/api'
import { MAX_PAYLOAD_SET_SIZE } from '@/services/api'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'

const props = withDefaults(
  defineProps<{
    kind: PayloadKind
    config: Record<string, unknown>
    disabled?: boolean
  }>(),
  { disabled: false }
)

const emit = defineEmits<{
  'update:config': [value: Record<string, unknown>]
}>()

const numberFormats = [
  { label: '十进制', value: 'decimal' },
  { label: '十六进制', value: 'hex' }
]
const dateUnits = [
  { label: '分钟', value: 'minutes' },
  { label: '小时', value: 'hours' },
  { label: '天', value: 'days' }
]
const caseModes = [
  { label: '转小写', value: 'lower' },
  { label: '转大写', value: 'upper' },
  { label: '词首大写', value: 'properName' },
  { label: '交替大小写', value: 'alternateCase' }
]

function str(key: string, fallback: string): string {
  return typeof props.config[key] === 'string' ? (props.config[key] as string) : fallback
}

function num(key: string, fallback: number): number {
  return typeof props.config[key] === 'number' ? (props.config[key] as number) : fallback
}

function set(key: string, value: unknown): void {
  emit('update:config', { ...props.config, [key]: value })
}

function setNum(key: string, value: string | number): void {
  const numeric = Number(value)
  if (Number.isFinite(numeric)) set(key, Math.trunc(numeric))
}

const warning = computed(() => {
  switch (props.kind) {
    case 'numbers': {
      const from = num('from', 0)
      const to = num('to', 0)
      const step = num('step', 1)
      if (step === 0) return '步进不能为 0。'
      if ((to >= from && step < 0) || (to < from && step > 0)) {
        return '步进方向与起止范围不一致，预览为空。'
      }
      return ''
    }
    case 'dates': {
      const from = Date.parse(str('from', ''))
      const to = Date.parse(str('to', ''))
      if (Number.isNaN(from) || Number.isNaN(to)) return '日期无法解析，请使用 YYYY-MM-DD。'
      if (to < from) return '结束日期早于开始日期，预览为空。'
      return ''
    }
    case 'bruteForcer': {
      if (!str('charset', '')) return '字符集不能为空。'
      if (num('minLength', 1) > num('maxLength', 1)) return '最短长度不能大于最长长度。'
      return ''
    }
    case 'nullPayloads':
      return num('count', 1) < 1 ? '次数至少为 1。' : ''
    default:
      return ''
  }
})
</script>

<style scoped>
.kind-form {
  @apply flex flex-col gap-1;
}

.field-grid {
  @apply flex flex-wrap items-end gap-2;
}

:deep(.g-input__label),
:deep(.g-select__label) {
  @apply text-[11px] font-normal text-gray-500;
}

.hint {
  @apply text-[11px] text-gray-400;
}

.warning {
  @apply text-xs text-amber-600;
}
</style>
