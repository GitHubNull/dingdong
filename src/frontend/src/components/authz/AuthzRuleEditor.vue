<template>
  <div class="rule-editor">
    <div class="row">
      <label class="field-label">{{ t('authz.rule.name') }}</label>
      <GInput :model-value="modelValue.name" @update:model-value="patch({ name: $event })" />
    </div>
    <div class="row wrap">
      <label class="field-label">{{ t('authz.rule.successColor') }}</label>
      <input
        type="color"
        class="color-input"
        :value="modelValue.successColor ?? '#ff0000'"
        @input="patch({ successColor: ($event.target as HTMLInputElement).value })"
      />
      <label class="field-label">{{ t('authz.rule.successNote') }}</label>
      <GInput
        :model-value="modelValue.successNote ?? ''"
        @update:model-value="patch({ successNote: $event })"
      />
    </div>
    <div class="row wrap">
      <label class="field-label">{{ t('authz.rule.failureColor') }}</label>
      <input
        type="color"
        class="color-input"
        :value="modelValue.failureColor ?? '#90ee90'"
        @input="patch({ failureColor: ($event.target as HTMLInputElement).value })"
      />
      <label class="field-label">{{ t('authz.rule.failureNote') }}</label>
      <GInput
        :model-value="modelValue.failureNote ?? ''"
        @update:model-value="patch({ failureNote: $event })"
      />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.rule.remark') }}</label>
      <GInput :model-value="modelValue.remark ?? ''" @update:model-value="patch({ remark: $event })" />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.rule.persistent') }}</label>
      <GSwitch
        :model-value="modelValue.persistent ?? false"
        size="small"
        @update:model-value="patch({ persistent: $event })"
      />
      <span class="hint-text">{{ t('authz.rule.persistentHint') }}</span>
    </div>

    <div class="conditions-block">
      <div class="conditions-head">
        <span class="head-label">{{ t('authz.rule.conditions') }}</span>
        <GButton variant="icon" size="xs" @click="addCondition">
          {{ t('authz.rule.addCondition') }}
        </GButton>
      </div>
      <div
        v-for="(condition, index) in modelValue.conditions"
        :key="index"
        class="condition-row"
      >
        <GSelect
          :model-value="condition.operator ?? 'and'"
          :options="operatorOptions"
          class="op-select"
          :disabled="index === 0"
          @update:model-value="patchCondition(index, { operator: String($event) as 'and' | 'or' })"
        />
        <input
          type="checkbox"
          :checked="condition.negate"
          :title="t('authz.rule.negate')"
          @change="patchCondition(index, { negate: ($event.target as HTMLInputElement).checked })"
        />
        <GSelect
          :model-value="condition.target"
          :options="targetOptions"
          class="target-select"
          @update:model-value="patchCondition(index, { target: String($event) as AuthzRuleTarget })"
        />
        <GSelect
          :model-value="condition.method"
          :options="methodOptions"
          class="method-select"
          @update:model-value="patchCondition(index, { method: String($event) as AuthzRuleMethod })"
        />
        <GInput
          :model-value="condition.expression"
          class="expression-input"
          @update:model-value="patchCondition(index, { expression: $event })"
        />
        <GSwitch
          :model-value="condition.enabled ?? true"
          size="small"
          @update:model-value="patchCondition(index, { enabled: $event })"
        />
        <GButton variant="icon" size="xs" class="delete-btn" @click="removeCondition(index)">
          <DdDelete size="12" />
        </GButton>
      </div>
      <GEmpty
        v-if="modelValue.conditions.length === 0"
        size="small"
        :description="t('authz.rule.conditionCount', { count: 0 })"
      >
        <template #actions>
          <GEmptyAction :icon="DdPlus" :label="t('authz.rule.addCondition')" @click="addCondition" />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import type { AuthzRule, AuthzRuleCondition, AuthzRuleMethod, AuthzRuleTarget } from '@/services/api'

const props = defineProps<{ modelValue: AuthzRule }>()
const emit = defineEmits<{ 'update:modelValue': [value: AuthzRule] }>()

const { t } = useI18n()

const operatorOptions = computed(() => [
  { value: 'and', label: t('authz.rule.operatorAnd') },
  { value: 'or', label: t('authz.rule.operatorOr') }
])

const targetOptions = computed(() => [
  { value: 'statusCode', label: t('authz.rule.targetStatusCode') },
  { value: 'responseHeader', label: t('authz.rule.targetResponseHeader') },
  { value: 'responseBody', label: t('authz.rule.targetResponseBody') },
  { value: 'responseTime', label: t('authz.rule.targetResponseTime') },
  { value: 'similarity', label: t('authz.rule.targetSimilarity') }
])

const methodOptions = computed(() => [
  { value: 'regex', label: t('authz.rule.methodRegex') },
  { value: 'contains', label: t('authz.rule.methodContains') },
  { value: 'notContains', label: t('authz.rule.methodNotContains') },
  { value: 'equals', label: t('authz.rule.methodEquals') },
  { value: 'notEquals', label: t('authz.rule.methodNotEquals') },
  { value: 'greaterThan', label: t('authz.rule.methodGreaterThan') },
  { value: 'lessThan', label: t('authz.rule.methodLessThan') },
  { value: 'numericEquals', label: t('authz.rule.methodNumericEquals') },
  { value: 'lengthDiff', label: t('authz.rule.methodLengthDiff') }
])

function patch(partial: Partial<AuthzRule>): void {
  emit('update:modelValue', { ...props.modelValue, ...partial })
}

function patchCondition(index: number, partial: Partial<AuthzRuleCondition>): void {
  const conditions = props.modelValue.conditions.map((condition, i) =>
    i === index ? { ...condition, ...partial } : condition
  )
  emit('update:modelValue', { ...props.modelValue, conditions })
}

function addCondition(): void {
  const condition: AuthzRuleCondition = {
    target: 'statusCode',
    method: 'equals',
    expression: '',
    negate: false,
    operator: 'and',
    enabled: true,
    sortOrder: props.modelValue.conditions.length
  }
  emit('update:modelValue', {
    ...props.modelValue,
    conditions: [...props.modelValue.conditions, condition]
  })
}

function removeCondition(index: number): void {
  emit('update:modelValue', {
    ...props.modelValue,
    conditions: props.modelValue.conditions.filter((_, i) => i !== index)
  })
}
</script>

<style scoped>
.rule-editor {
  @apply flex flex-col gap-3;
}

.row {
  @apply flex items-center gap-2;
}

.row.wrap {
  @apply flex-wrap;
}

.field-label {
  @apply w-20 shrink-0 text-[11px] text-gray-500;
}

.color-input {
  @apply h-6 w-10 cursor-pointer rounded border border-gray-200;
}

.conditions-block {
  @apply flex flex-col gap-1.5 rounded border border-gray-100 p-2;
}

.conditions-head {
  @apply flex items-center justify-between;
}

.head-label {
  @apply text-[11px] font-semibold text-gray-600;
}

.condition-row {
  @apply flex items-center gap-1.5;
}

.op-select {
  @apply w-20;
}

.target-select {
  @apply w-24;
}

.method-select {
  @apply w-28;
}

.expression-input {
  @apply min-w-0 flex-1;
}

.delete-btn {
  @apply text-gray-400 hover:text-red-500;
}

.hint-text {
  @apply text-[10px] text-gray-400;
}
</style>
