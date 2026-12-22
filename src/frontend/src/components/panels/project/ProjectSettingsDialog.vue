<template>
  <GModal
    :model-value="modelValue"
    :title="t('common.project.settingsDialog.title')"
    size="medium"
    :mask-closable="!busy"
    :close-on-escape="!busy"
    @update:model-value="handleUpdate"
  >
    <div class="settings-form">
      <label class="field">
        <span class="field-label">{{ t('common.project.settingsDialog.tempDir') }}</span>
        <div class="path-row">
          <GInput v-model="tempDir" :placeholder="settings?.defaultTemporaryProjectDir ?? ''" />
          <GButton size="sm" variant="secondary" @click="chooseDirectory">
            {{ t('common.project.settingsDialog.chooseDir') }}
          </GButton>
          <GButton size="sm" variant="secondary" @click="resetDefault">
            {{ t('common.project.settingsDialog.resetDefault') }}
          </GButton>
        </div>
        <span class="field-hint">{{ t('common.project.settingsDialog.tempDirHint') }}</span>
      </label>

      <label class="field">
        <span class="field-label">{{ t('common.project.settingsDialog.template') }}</span>
        <GInput v-model="template" />
        <span class="field-hint">{{ t('common.project.settingsDialog.templateHint') }}</span>
      </label>

      <div class="preview-row">
        <span class="field-label">{{ t('common.project.settingsDialog.preview') }}</span>
        <code class="preview-name">{{ preview || '-' }}</code>
      </div>
      <p v-if="previewError" class="form-error">{{ previewError }}</p>
      <p v-if="dirError" class="form-error">{{ dirError }}</p>

      <div class="limit-field">
        <div class="limit-row">
          <span class="field-label">{{ t('common.project.settingsDialog.recentLimit') }}</span>
          <GNumberInput
            v-model="recentLimit"
            class="limit-input"
            size="small"
            :min="RECENT_LIMIT_MIN"
            :max="RECENT_LIMIT_MAX"
            :precision="0"
            controls
          />
        </div>
        <span class="field-hint">{{ t('common.project.settingsDialog.recentLimitHint') }}</span>
      </div>

      <div class="extra-actions">
        <GButton size="sm" variant="secondary" :loading="busy" @click="emit('pin')">
          {{ t('common.project.settingsDialog.pin') }}
        </GButton>
        <GButton size="sm" variant="danger" :loading="busy" @click="emit('clearRecent')">
          {{ t('common.project.settingsDialog.clearRecent') }}
        </GButton>
      </div>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <GButton variant="secondary" :disabled="busy" @click="close">
          {{ t('common.project.confirm.cancel') }}
        </GButton>
        <GButton variant="primary" :loading="busy" @click="submit">
          {{ t('common.project.settingsDialog.save') }}
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import type { ProjectSettings, ProjectSettingsInput } from '@/services/api/projectTypes'
import {
  RECENT_LIMIT_MAX,
  RECENT_LIMIT_MIN,
  useProjectPreferences
} from './useProjectPreferences'

const props = defineProps<{
  modelValue: boolean
  busy: boolean
  settings: ProjectSettings | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [input: ProjectSettingsInput]
  pin: []
  clearRecent: []
}>()

const { t } = useI18n()
const {
  tempDir,
  template,
  recentLimit,
  preview,
  previewError,
  dirError,
  applySettings,
  chooseDirectory,
  resetDefaultDir,
  resetDefaultTemplate,
  buildInput,
  deactivate
} = useProjectPreferences()

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) applySettings(props.settings)
    else deactivate()
  }
)

function handleUpdate(value: boolean): void {
  if (!value) close()
}

function close(): void {
  if (props.busy) return
  emit('update:modelValue', false)
}

function resetDefault(): void {
  resetDefaultDir()
  resetDefaultTemplate()
}

function submit(): void {
  if (previewError.value) return
  emit('save', buildInput())
}
</script>

<style scoped>
.settings-form {
  @apply flex flex-col gap-4;
}

.field {
  @apply flex flex-col gap-1.5;
}

.field-label {
  @apply text-sm font-medium text-gray-700;
}

.field-hint {
  @apply text-xs text-gray-500;
}

.path-row {
  @apply flex items-center gap-2;
}

.preview-row {
  @apply flex items-center justify-between rounded border border-gray-200 bg-gray-50 px-3 py-2;
}

.preview-name {
  @apply text-xs text-gray-700;
}

.limit-field {
  @apply flex flex-col gap-1.5;
}

.limit-row {
  @apply flex items-center justify-between gap-2;
}

.limit-input {
  @apply w-24;
}

.extra-actions {
  @apply flex flex-wrap gap-2 border-t border-gray-100 pt-3;
}

.form-error {
  @apply text-sm text-red-600;
}

.dialog-footer {
  @apply flex justify-end gap-2;
}
</style>