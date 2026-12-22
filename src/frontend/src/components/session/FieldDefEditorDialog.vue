<template>
  <GModal
    :model-value="modelValue"
    :title="isNew ? t('session.fieldDefs.addTitle') : t('session.fieldDefs.editTitle', { name: def?.fieldName ?? '' })"
    size="small"
    :width="640"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="draft" class="editor-body">
      <div class="basic-grid">
        <label class="field">
          <span class="field-label">{{ t('session.fieldDefs.name') }}</span>
          <input
            v-model="draft.fieldName"
            type="text"
            class="g-input"
            :class="{ invalid: nameInvalid }"
            :placeholder="t('session.fieldDefs.namePlaceholder')"
          />
        </label>
        <label class="field">
          <span class="field-label">{{ t('session.fieldDefs.position') }}</span>
          <GSelect
            class="field-select"
            :model-value="draft.position"
            :options="locationOptions"
            @update:model-value="setDraftPosition"
          />
        </label>
        <label class="field row-enabled">
          <span class="field-label">{{ t('session.fieldDefs.enabled') }}</span>
          <GSwitch v-model="draft.enabled" size="small" />
        </label>
      </div>

      <label class="field">
        <span class="field-label">{{ t('session.fieldDefs.expression') }}</span>
        <input
          v-model="draft.expression"
          type="text"
          class="g-input mono"
          :class="{ invalid: expressionInvalid }"
          :placeholder="expressionHint"
        />
        <small class="field-hint">{{ expressionHint }}</small>
      </label>

      <label class="field">
        <span class="field-label">{{ t('session.fieldDefs.remark') }}</span>
        <input
          v-model="draft.remark"
          type="text"
          class="g-input"
          :placeholder="t('session.fieldDefs.remarkPlaceholder')"
        />
      </label>
    </div>

    <template #footer>
      <span v-if="nameInvalid" class="form-error">{{ t('session.fieldDefs.nameRequired') }}</span>
      <span v-else-if="expressionInvalid" class="form-error">{{ t('session.fieldDefs.expressionRequired') }}</span>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('common.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="handleSave">
        {{ t('common.save') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import {
  SESSION_LOCATIONS,
  type SessionFieldDef,
  type SessionLocation
} from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const props = defineProps<{
  modelValue: boolean
  def: SessionFieldDef | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [def: SessionFieldDef]
}>()

const { t } = useI18n()
const config = sessionStore.config

const draft = ref<SessionFieldDef | null>(null)
const nameInvalid = ref(false)
const expressionInvalid = ref(false)

const isNew = computed(() => !props.def)
const expressionHint = computed(() => {
  const location = draft.value?.position ?? 'header'
  return location === 'header'
    ? t('session.fieldDefs.expressionHeaderHint')
    : t('session.fieldDefs.expressionBodyHint')
})
const locationOptions = computed(() =>
  SESSION_LOCATIONS.map(location => ({ value: location, label: t(`session.locations.${location}`) }))
)

function setDraftPosition(value: string | number): void {
  if (draft.value) draft.value.position = value as SessionLocation
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    nameInvalid.value = false
    expressionInvalid.value = false
    draft.value = props.def
      ? (JSON.parse(JSON.stringify(props.def)) as SessionFieldDef)
      : {
          id: sessionStore.newId(),
          fieldName: t('session.fieldDefs.defaultName', { index: config.value.fieldDefs.length + 1 }),
          position: 'header' as SessionLocation,
          expression: '',
          remark: '',
          enabled: true
        }
  }
)

function handleSave(): void {
  const current = draft.value
  if (!current) return
  const fieldName = current.fieldName.trim()
  const expression = current.expression.trim()
  nameInvalid.value = !fieldName
  expressionInvalid.value = !expression
  if (nameInvalid.value || expressionInvalid.value) return
  emit('save', { ...current, fieldName, expression, remark: current.remark.trim() })
}
</script>

<style scoped>
.editor-body {
  @apply flex flex-col gap-3 px-4 py-3;
}

.basic-grid {
  @apply grid items-end gap-3;
  grid-template-columns: 1fr 1fr auto;
}

.field {
  @apply flex min-w-0 flex-col gap-1;
}

.row-enabled {
  @apply items-start;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-hint {
  @apply text-[10px] leading-4 text-gray-400;
}

.g-input {
  @apply w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
}

.g-input.mono {
  @apply font-mono;
}

.g-input.invalid {
  @apply border-red-400;
}

.field-select :deep(.g-select) {
  @apply w-full rounded border border-gray-300 bg-white text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
  padding: 0.25rem 1.5rem 0.25rem 0.5rem;
}

.field-select :deep(.g-select__arrow) {
  right: 0.375rem;
}

.form-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>
