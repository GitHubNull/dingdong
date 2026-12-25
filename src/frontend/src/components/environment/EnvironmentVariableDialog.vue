<template>
  <GModal
    :model-value="modelValue"
    :title="isNew ? t('environment.editor.addTitle') : t('environment.editor.editTitle')"
    size="large"
    :width="900"
    :height="640"
    compact-header
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="editor-body">
      <div class="form-row cols-2">
        <label class="field">
          <span class="field-label">{{ t('environment.editor.name') }}</span>
          <input
            v-model="draft.name"
            type="text"
            class="field-input mono"
            :class="{ invalid: showErrors && validation.name }"
            :placeholder="t('environment.editor.namePlaceholder')"
            spellcheck="false"
          />
          <span v-if="showErrors && validation.name" class="field-error">{{ nameError }}</span>
          <span v-else class="field-hint">{{ t('environment.editor.nameHint') }}</span>
        </label>
        <label class="field">
          <span class="field-label">{{ t('environment.editor.type') }}</span>
          <GSelect
            class="field-select"
            :model-value="draft.type"
            :options="typeOptions"
            :aria-label="t('environment.editor.type')"
            @update:model-value="setType"
          />
        </label>
      </div>

      <div class="form-row" :class="needsLength ? 'cols-2' : 'cols-1'">
        <label class="field">
          <span class="field-label">{{ t('environment.editor.autoUpdateType') }}</span>
          <GSelect
            class="field-select"
            :model-value="draft.autoUpdateType"
            :options="autoUpdateOptions"
            :aria-label="t('environment.editor.autoUpdateType')"
            @update:model-value="onAutoUpdateChange"
          />
          <span class="field-hint">{{ t(`environment.autoUpdateHint.${draft.autoUpdateType}`) }}</span>
        </label>
        <label v-if="needsLength" class="field">
          <span class="field-label">{{ t('environment.editor.length') }}</span>
          <input
            v-model.number="draft.length"
            type="number"
            class="field-input"
            :class="{ invalid: showErrors && validation.length }"
            min="1"
            :max="MAX_RANDOM_LENGTH"
            step="1"
          />
          <span v-if="showErrors && validation.length" class="field-error">
            {{ t('environment.editor.lengthError', { max: MAX_RANDOM_LENGTH }) }}
          </span>
          <span v-else class="field-hint">
            {{ t('environment.editor.lengthHint', { max: MAX_RANDOM_LENGTH }) }}
          </span>
        </label>
      </div>

      <div class="form-row cols-2">
        <label class="field">
          <span class="field-label">{{ t('environment.editor.value') }}</span>
          <input
            v-model="draft.value"
            type="text"
            class="field-input mono"
            :class="{ invalid: showErrors && validation.value }"
            :placeholder="t('environment.editor.valuePlaceholder')"
            spellcheck="false"
          />
          <span v-if="showErrors && validation.value" class="field-error">
            {{ t('environment.editor.incrementInvalidValue') }}
          </span>
        </label>
        <label class="field">
          <span class="field-label">{{ t('environment.editor.defaultValue') }}</span>
          <input
            v-model="draft.defaultValue"
            type="text"
            class="field-input mono"
            :class="{ invalid: showErrors && validation.defaultValue }"
            :placeholder="t('environment.editor.defaultValuePlaceholder')"
            spellcheck="false"
          />
          <span v-if="showErrors && validation.defaultValue" class="field-error">
            {{ t('environment.editor.incrementInvalidDefault') }}
          </span>
        </label>
      </div>

      <div class="form-row cols-2">
        <div class="toggle-row">
          <label class="toggle-field">
            <span class="field-label">{{ t('environment.editor.enabled') }}</span>
            <GSwitch v-model="draft.enabled" size="small" />
          </label>
          <label class="toggle-field">
            <span class="field-label">{{ t('environment.editor.persistent') }}</span>
            <GSwitch v-model="draft.persistent" size="small" />
          </label>
        </div>
        <label class="field">
          <span class="field-label">{{ t('environment.editor.description') }}</span>
          <input
            v-model="draft.description"
            type="text"
            class="field-input"
            :class="{ invalid: showErrors && validation.description }"
            :placeholder="t('environment.editor.descriptionPlaceholder')"
          />
          <span v-if="showErrors && validation.description" class="field-error">
            {{ t('environment.editor.descriptionTooLong', { max: MAX_DESCRIPTION_LEN }) }}
          </span>
        </label>
      </div>
      <p class="persistent-note">{{ t('environment.editor.persistentHint') }}</p>

      <EnvironmentScriptSection
        v-if="draft.autoUpdateType === 'goScript'"
        v-model:script="draft.script"
        :variable="draft"
        :invalid="showErrors && !!validation.script"
      />
    </div>

    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('environment.editor.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="submit">
        {{ t('environment.editor.save') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import EnvironmentScriptSection from '@/components/environment/EnvironmentScriptSection.vue'
import {
  autoUpdateNeedsLength,
  createEnvVariable,
  ENV_AUTO_UPDATE_TYPES,
  ENV_VAR_TYPES,
  MAX_DESCRIPTION_LEN,
  MAX_RANDOM_LENGTH,
  type EnvAutoUpdate,
  type EnvVarType,
  type EnvVariable
} from '@/services/api/environmentTypes'
import {
  DEFAULT_GO_SCRIPT,
  hasValidationErrors,
  validateEnvVariableDraft
} from './environmentUtils'

const props = defineProps<{
  modelValue: boolean
  variable: EnvVariable | null
  existingNames: string[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [variable: EnvVariable]
}>()

const { t } = useI18n()

const draft = ref<EnvVariable>(createEnvVariable())
const originalName = ref('')
const submitted = ref(false)

const isNew = computed(() => props.variable === null)
const typeOptions = computed(() =>
  ENV_VAR_TYPES.map(type => ({ value: type, label: t(`environment.varType.${type}`) }))
)
const autoUpdateOptions = computed(() =>
  ENV_AUTO_UPDATE_TYPES.map(kind => ({ value: kind, label: t(`environment.autoUpdate.${kind}`) }))
)
const needsLength = computed(() => autoUpdateNeedsLength(draft.value.autoUpdateType))
const validation = computed(() =>
  validateEnvVariableDraft(draft.value, props.existingNames, originalName.value || undefined)
)
const showErrors = computed(() => submitted.value)
const nameError = computed(() => {
  switch (validation.value.name) {
    case 'required':
      return t('environment.editor.nameRequired')
    case 'invalid':
      return t('environment.editor.nameInvalid')
    case 'duplicate':
      return t('environment.editor.nameDuplicate')
    case 'tooLong':
      return t('environment.editor.nameTooLong', { max: 128 })
    default:
      return ''
  }
})

function reset(): void {
  const source = props.variable
  originalName.value = source?.name ?? ''
  draft.value = source ? { ...source } : createEnvVariable()
  submitted.value = false
}

watch(
  () => [props.modelValue, props.variable] as const,
  ([open]) => {
    if (open) reset()
  },
  { immediate: true }
)

function setType(value: string | number): void {
  draft.value.type = value as EnvVarType
}

function onAutoUpdateChange(value: string | number): void {
  const next = value as EnvAutoUpdate
  draft.value.autoUpdateType = next
  if (next === 'goScript' && !draft.value.script.trim()) {
    draft.value.script = DEFAULT_GO_SCRIPT
  }
}

function submit(): void {
  submitted.value = true
  if (hasValidationErrors(validation.value)) return
  const result: EnvVariable = {
    ...draft.value,
    name: draft.value.name.trim(),
    description: draft.value.description.trim()
  }
  emit('save', result)
}
</script>

<style scoped>
.editor-body {
  @apply flex flex-col gap-3;
}

.form-row {
  @apply grid gap-3;
}

.form-row.cols-2 {
  @apply grid-cols-2;
}

.form-row.cols-1 {
  @apply grid-cols-1;
}

.field {
  @apply flex min-w-0 flex-col gap-1;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-input {
  @apply w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800 outline-none transition-colors focus:border-blue-400 focus:ring-2 focus:ring-blue-100;
}

.field-input.mono {
  @apply font-mono text-[13px];
}

.field-input.invalid {
  @apply border-red-400 focus:border-red-400 focus:ring-red-100;
}

.field-select :deep(.g-select) {
  @apply rounded-lg border border-gray-300 bg-white text-sm text-gray-800;
  padding: 0.375rem 2rem 0.375rem 0.625rem;
}

.field-select :deep(.g-select__arrow) {
  right: 0.5rem;
}

.field-hint {
  @apply text-[11px] leading-4 text-gray-500;
}

.field-error {
  @apply text-[11px] leading-4 text-red-600;
}

.toggle-row {
  @apply flex items-end gap-5 pb-1.5;
}

.toggle-field {
  @apply flex items-center gap-2 text-xs text-gray-700;
}

.persistent-note {
  @apply -mt-1 text-[11px] text-gray-500;
}
</style>
