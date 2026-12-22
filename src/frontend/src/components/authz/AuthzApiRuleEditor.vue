<template>
  <div class="editor-form">
    <div class="row">
      <label class="field-label">{{ t('authz.api.priority') }}</label>
      <GInput
        :model-value="String(rule.priority ?? 1)"
        type="number"
        :min="1"
        :max="999"
        class="flex-1"
        @update:model-value="patch({ priority: clamp(Number($event) || 1) })"
      />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.name') }}</label>
      <GInput :model-value="rule.name ?? ''" class="flex-1" @update:model-value="patch({ name: $event })" />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.source') }}</label>
      <GSelect
        :model-value="rule.source"
        :options="sourceOptions"
        class="flex-1"
        @update:model-value="updateSource(String($event))"
      />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.method') }}</label>
      <GSelect
        :model-value="rule.method"
        :options="methodOptions"
        class="flex-1"
        @update:model-value="patch({ method: $event as AuthzApiRule['method'] })"
      />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.expression') }}</label>
      <div class="expr-field">
        <GInput
          :model-value="rule.expression"
          class="w-full"
          @update:model-value="patch({ expression: $event })"
        />
        <span class="expr-hint">{{ t('authz.api.expressionHints.' + rule.method) }}</span>
      </div>
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.enabled') }}</label>
      <GSwitch :model-value="rule.enabled ?? false" size="small" @update:model-value="patch({ enabled: $event })" />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.remark') }}</label>
      <GInput :model-value="rule.remark ?? ''" class="flex-1" @update:model-value="patch({ remark: $event })" />
    </div>
    <div class="row">
      <label class="field-label">{{ t('authz.api.global') }}</label>
      <GSwitch :model-value="rule.global ?? false" size="small" @update:model-value="patch({ global: $event })" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import type { AuthzApiRule } from '@/services/api'

const props = defineProps<{ rule: AuthzApiRule }>()
const emit = defineEmits<{ 'update:rule': [value: AuthzApiRule] }>()

const { t } = useI18n()

const SOURCES = ['URL_PATH', 'URL_QUERY', 'HEADER', 'BODY'] as const
const BODY_METHODS = ['REGEX', 'SUBSTR', 'JSON_PATH', 'XPATH'] as const

const sourceOptions = computed(() =>
  SOURCES.map((source) => ({ value: source, label: t('authz.api.sources.' + source) }))
)
const methodOptions = computed(() => {
  const methods = props.rule.source === 'BODY' ? BODY_METHODS : (['REGEX', 'SUBSTR'] as const)
  return methods.map((method) => ({ value: method, label: t('authz.api.methods.' + method) }))
})

function clamp(value: number): number {
  return Math.min(999, Math.max(1, value))
}

function patch(partial: Partial<AuthzApiRule>): void {
  emit('update:rule', { ...props.rule, ...partial })
}

function updateSource(source: string): void {
  const next = source as AuthzApiRule['source']
  const method = props.rule.method
  const allowed = next === 'BODY' || method === 'REGEX' || method === 'SUBSTR'
  patch({ source: next, method: allowed ? method : 'REGEX' })
}
</script>

<style scoped>
.editor-form {
  @apply flex flex-col gap-3 py-1;
}

.row {
  @apply flex items-center gap-3;
}

.field-label {
  @apply w-20 shrink-0 text-xs text-gray-500;
}

.expr-field {
  @apply flex min-w-0 flex-1 flex-col gap-0.5;
}

.expr-hint {
  @apply text-[10px] text-gray-400;
}
</style>
