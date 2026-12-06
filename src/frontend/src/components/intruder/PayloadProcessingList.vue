<template>
  <div class="processing-list">
    <div v-for="(rule, ruleIndex) in rules" :key="ruleIndex" class="rule-row">
      <input
        type="checkbox"
        :title="t('intruder.processing.enable')"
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
        <option value="prefix">{{ t('intruder.processing.prefix') }}</option>
        <option value="suffix">{{ t('intruder.processing.suffix') }}</option>
        <option value="replace">{{ t('intruder.processing.replace') }}</option>
        <option value="urlencode">{{ t('intruder.processing.urlencode') }}</option>
        <option value="base64encode">{{ t('intruder.processing.base64encode') }}</option>
        <option value="base64decode">{{ t('intruder.processing.base64decode') }}</option>
      </select>
      <input
        v-if="rule.type === 'prefix' || rule.type === 'suffix'"
        class="field-input arg-input"
        :placeholder="t('intruder.processing.argContent')"
        :value="rule.args[0] ?? ''"
        :disabled="running"
        @input="updateRuleArgs(ruleIndex, 0, $event)"
      />
      <template v-if="rule.type === 'replace'">
        <input class="field-input arg-input" :placeholder="t('intruder.processing.argFind')" :value="rule.args[0] ?? ''" :disabled="running" @input="updateRuleArgs(ruleIndex, 0, $event)" />
        <input class="field-input arg-input" :placeholder="t('intruder.processing.argReplace')" :value="rule.args[1] ?? ''" :disabled="running" @input="updateRuleArgs(ruleIndex, 1, $event)" />
      </template>
      <button type="button" class="mini-btn" :title="t('intruder.processing.moveUp')" :disabled="running" @click="moveRule(ruleIndex, -1)">
        <RiArrowUpLine size="12" />
      </button>
      <button type="button" class="mini-btn" :title="t('intruder.processing.moveDown')" :disabled="running" @click="moveRule(ruleIndex, 1)">
        <RiArrowDownLine size="12" />
      </button>
      <button type="button" class="mini-btn" :title="t('intruder.processing.removeRule')" :disabled="running" @click="removeRule(ruleIndex)">
        <RiDeleteBinLine size="12" />
      </button>
    </div>
    <GEmpty v-if="rules.length === 0" size="small" :description="t('intruder.processing.empty')">
      <template #actions>
        <GEmptyAction :icon="RiAddLine" :label="t('intruder.payloadsPanel.addRule')" @click="!running && emit('add')" />
      </template>
    </GEmpty>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBinLine } from '@remixicon/vue'

import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import type { ProcessingRule, ProcessingRuleType } from '@/services/api'

interface Props {
  rules: ProcessingRule[]
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:rules': [value: ProcessingRule[]]
  add: []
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
</style>
