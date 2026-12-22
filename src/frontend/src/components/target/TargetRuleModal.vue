<template>
  <GModal
    :model-value="modelValue"
    :title="title"
    size="large"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <form id="scope-rule-form" class="rule-form" @submit.prevent="handleSubmit">
      <div class="rule-checks">
        <label><input v-model="form.enabled" type="checkbox" /> {{ t('target.ruleTable.colEnabled') }}</label>
        <label><input v-model="form.includeSubdomains" type="checkbox" /> {{ t('target.ruleTable.colIncludeSubdomains') }}</label>
      </div>

      <label class="rule-field">
        <span>{{ t('target.ruleTable.colPrefix') }}</span>
        <input
          v-model="form.prefix"
          class="rule-input font-mono"
          type="text"
          spellcheck="false"
          placeholder="https://example.com/"
        />
        <small>{{ t('target.ruleModal.simpleHint') }}</small>
      </label>

      <template v-if="advanced">
        <div class="advanced-grid">
          <label class="rule-field">
            <span>{{ t('target.ruleTable.colProtocol') }}</span>
            <input v-model="form.protocol" class="rule-input font-mono" placeholder="https?" />
          </label>
          <label class="rule-field">
            <span>{{ t('target.ruleTable.colHost') }}</span>
            <input
              v-model="form.hostOrIpRange"
              class="rule-input font-mono"
              :placeholder="t('target.ruleModal.patternPlaceholder')"
            />
          </label>
          <label class="rule-field">
            <span>{{ t('target.ruleTable.colPort') }}</span>
            <input v-model="form.port" class="rule-input font-mono" placeholder="80|443" />
          </label>
          <label class="rule-field">
            <span>{{ t('target.ruleTable.colFile') }}</span>
            <input v-model="form.file" class="rule-input font-mono" placeholder="/api/.*" />
          </label>
        </div>
        <p class="advanced-hint">
          {{ t('target.ruleModal.advancedHint') }}
        </p>
      </template>

      <p v-if="errorText" class="rule-error" role="alert">{{ errorText }}</p>
    </form>

    <template #footer>
      <button type="button" class="modal-btn" @click="emit('update:modelValue', false)">{{ t('target.ruleModal.cancel') }}</button>
      <button type="submit" form="scope-rule-form" class="modal-btn primary">{{ t('target.ruleModal.confirm') }}</button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import type { ScopeRule } from '@/services/api'
import { cloneScopeRule, createScopeRule, validateScopeRule, type ScopeRuleKind } from './scopeRules'

interface Props {
  modelValue: boolean
  rule: ScopeRule | null
  advanced: boolean
  kind: ScopeRuleKind
}

const { t } = useI18n()

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [rule: ScopeRule]
}>()

const form = ref<ScopeRule>(createScopeRule())
const errorText = ref<string | null>(null)
const title = computed(() => t('target.ruleModal.title', { action: props.rule ? t('target.ruleModal.edit') : t('target.ruleModal.add'), kind: props.kind === 'includes' ? t('target.ruleModal.includes') : t('target.ruleModal.excludes') }))

watch(() => props.modelValue, open => {
  if (!open) return
  form.value = props.rule ? cloneScopeRule(props.rule) : createScopeRule()
  errorText.value = null
})

function handleSubmit() {
  const candidate = { ...cloneScopeRule(form.value), prefix: form.value.prefix.trim() }
  errorText.value = validateScopeRule(candidate, props.advanced)
  if (errorText.value) return
  emit('save', candidate)
  emit('update:modelValue', false)
}
</script>

<style scoped>
.rule-form {
  @apply flex flex-col gap-4;
}

.rule-checks {
  @apply flex flex-wrap gap-6 text-sm text-gray-700;
}

.rule-checks label {
  @apply flex cursor-pointer items-center gap-2;
}

.rule-field {
  @apply flex flex-col gap-1.5 text-sm font-medium text-gray-700;
}

.rule-field small {
  @apply text-xs font-normal text-gray-500;
}

.rule-input {
  @apply h-9 w-full rounded border border-gray-300 px-3 text-sm font-normal text-gray-800
    focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100;
}

.advanced-grid {
  @apply grid grid-cols-1 gap-4 md:grid-cols-2;
}

.advanced-hint {
  @apply rounded bg-blue-50 p-3 text-xs leading-5 text-blue-700;
}

.rule-error {
  @apply text-xs leading-5 text-red-600;
}

.modal-btn {
  @apply rounded border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50;
}

.modal-btn.primary {
  @apply border-blue-600 bg-blue-600 text-on-accent hover:bg-blue-700;
}
</style>
