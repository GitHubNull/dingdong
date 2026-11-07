<template>
  <div class="processing-list">
    <div v-for="(rule, ruleIndex) in rules" :key="ruleIndex" class="rule-row">
      <input
        type="checkbox"
        title="启用规则"
        :checked="rule.enabled !== false"
        :disabled="running"
        @change="toggleEnabled(ruleIndex, $event)"
      />
      <select
        class="field-input"
        :value="rule.type"
        :disabled="running"
        @change="updateRule(ruleIndex, { ...rule, type: ($event.target as HTMLSelectElement).value as ProcessingRuleType })"
      >
        <option value="prefix">加前缀</option>
        <option value="suffix">加后缀</option>
        <option value="replace">替换</option>
        <option value="urlencode">URL 编码</option>
        <option value="base64encode">Base64 编码</option>
        <option value="base64decode">Base64 解码</option>
      </select>
      <input
        v-if="rule.type === 'prefix' || rule.type === 'suffix'"
        class="field-input arg-input"
        placeholder="内容"
        :value="rule.args[0] ?? ''"
        :disabled="running"
        @input="updateRuleArgs(ruleIndex, 0, $event)"
      />
      <template v-if="rule.type === 'replace'">
        <input class="field-input arg-input" placeholder="查找" :value="rule.args[0] ?? ''" :disabled="running" @input="updateRuleArgs(ruleIndex, 0, $event)" />
        <input class="field-input arg-input" placeholder="替换为" :value="rule.args[1] ?? ''" :disabled="running" @input="updateRuleArgs(ruleIndex, 1, $event)" />
      </template>
      <button type="button" class="mini-btn" title="上移" :disabled="running" @click="moveRule(ruleIndex, -1)">
        <RiArrowUpLine size="12" />
      </button>
      <button type="button" class="mini-btn" title="下移" :disabled="running" @click="moveRule(ruleIndex, 1)">
        <RiArrowDownLine size="12" />
      </button>
      <button type="button" class="mini-btn" title="删除规则" :disabled="running" @click="removeRule(ruleIndex)">
        <RiDeleteBinLine size="12" />
      </button>
    </div>
    <div v-if="rules.length === 0" class="empty-hint">无规则，点击「添加」创建。</div>
  </div>
</template>

<script setup lang="ts">
import { RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine } from '@remixicon/vue'

import type { ProcessingRule, ProcessingRuleType } from '@/services/api'

interface Props {
  rules: ProcessingRule[]
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:rules': [value: ProcessingRule[]]
}>()

function replaceRules(processing: ProcessingRule[]) {
  emit('update:rules', processing)
}

function toggleEnabled(ruleIndex: number, event: Event) {
  const rule = props.rules[ruleIndex]
  if (!rule) return
  const processing = props.rules.slice()
  processing[ruleIndex] = { ...rule, enabled: (event.target as HTMLInputElement).checked }
  replaceRules(processing)
}

function updateRule(ruleIndex: number, rule: ProcessingRule) {
  const processing = props.rules.slice()
  processing[ruleIndex] = rule
  replaceRules(processing)
}

function updateRuleArgs(ruleIndex: number, argIndex: number, event: Event) {
  const rule = props.rules[ruleIndex]
  if (!rule) return
  const args = rule.args.slice()
  args[argIndex] = (event.target as HTMLInputElement).value
  updateRule(ruleIndex, { ...rule, args })
}

function moveRule(ruleIndex: number, delta: -1 | 1) {
  const target = ruleIndex + delta
  if (target < 0 || target >= props.rules.length) return
  const processing = props.rules.slice()
  const [rule] = processing.splice(ruleIndex, 1)
  processing.splice(target, 0, rule)
  replaceRules(processing)
}

function removeRule(ruleIndex: number) {
  replaceRules(props.rules.filter((_, index) => index !== ruleIndex))
}
</script>

<style scoped>
.processing-list {
  @apply flex flex-col gap-1;
}

.rule-row {
  @apply flex items-center gap-1;
}

.field-input {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700;
}

.arg-input {
  @apply w-24;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}

.empty-hint {
  @apply text-xs text-gray-400;
}
</style>
