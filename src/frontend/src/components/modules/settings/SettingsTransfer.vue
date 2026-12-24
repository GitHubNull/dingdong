<template>
  <GModal
    :model-value="modelValue !== null"
    :title="mode === 'export' ? t('settings.transfer.exportTitle') : t('settings.transfer.importTitle')"
    size="medium"
    :mask-closable="!busy"
    :close-on-escape="!busy"
    @update:model-value="handleUpdate"
  >
    <div v-if="mode === 'export'" class="transfer-body">
      <p class="transfer-hint">{{ t('settings.transfer.exportHint') }}</p>
      <label v-for="option in exportOptions" :key="option.value" class="radio-row">
        <input v-model="exportScope" type="radio" name="settings-export-scope" :value="option.value" />
        <span>{{ option.label }}</span>
      </label>
    </div>

    <div v-else class="transfer-body">
      <p class="transfer-hint">{{ t('settings.transfer.importHint') }}</p>

      <div v-if="importResult" class="result-block">
        <div>
          <span class="result-title">{{ t('settings.transfer.appliedTitle') }}</span>
          <span v-if="importResult.applied.length" class="result-chips">
            <span v-for="key in importResult.applied" :key="key" class="result-chip">
              {{ appliedLabel(key) }}
            </span>
          </span>
          <span v-else class="result-none">{{ t('settings.transfer.appliedNone') }}</span>
        </div>
        <div v-if="importResult.warnings.length" class="warnings">
          <span class="result-title">{{ t('settings.transfer.warningsTitle') }}</span>
          <ul class="warning-list">
            <li v-for="(warning, index) in importResult.warnings" :key="index">{{ warning }}</li>
          </ul>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="transfer-footer">
        <GButton variant="secondary" :disabled="busy" @click="close">
          {{ importResult ? t('settings.transfer.done') : t('common.cancel') }}
        </GButton>
        <GButton
          v-if="!importResult"
          variant="primary"
          :loading="busy"
          @click="mode === 'export' ? handleExport() : handleImport()"
        >
          {{ mode === 'export' ? t('settings.transfer.exportConfirm') : t('settings.transfer.importConfirm') }}
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import type { SettingsExportScope, SettingsImportResult } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'

const props = defineProps<{ modelValue: 'export' | 'import' | null }>()

const emit = defineEmits<{
  'update:modelValue': [value: 'export' | 'import' | null]
  imported: []
}>()

const { t, te } = useI18n()

const mode = computed(() => props.modelValue)
const busy = ref(false)
const exportScope = ref<SettingsExportScope>('all')
const importResult = ref<SettingsImportResult | null>(null)

const exportOptions = computed<Array<{ value: SettingsExportScope; label: string }>>(() => [
  { value: 'all', label: t('settings.transfer.scopeAll') },
  { value: 'user', label: t('settings.transfer.scopeUser') },
  { value: 'project', label: t('settings.transfer.scopeProject') }
])

watch(
  () => props.modelValue,
  (value) => {
    if (!value) return
    busy.value = false
    importResult.value = null
    if (value === 'export') exportScope.value = 'all'
  }
)

function appliedLabel(key: string): string {
  const i18nKey = `settings.transfer.sections.${key}`
  return te(i18nKey) ? t(i18nKey) : key
}

function handleUpdate(value: boolean): void {
  if (!value) close()
}

function close(): void {
  if (busy.value) return
  emit('update:modelValue', null)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

async function handleExport(): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    const path = await ipcApiService.pickSettingsSavePath(buildTimestampedFileName('dingdong-settings', 'yaml'))
    if (!path) return
    const result = await ipcApiService.exportSettings(path, exportScope.value)
    if (result.warnings.length) toast.warning(result.warnings.join('；'))
    toast.success(t('settings.transfer.exported', { path: result.path }))
    emit('update:modelValue', null)
  } catch (cause) {
    toast.error(t('settings.transfer.exportFailed', { message: messageOf(cause) }))
  } finally {
    busy.value = false
  }
}

async function handleImport(): Promise<void> {
  if (busy.value) return
  busy.value = true
  try {
    const path = await ipcApiService.openFileDialog([
      { name: t('settings.transfer.fileFilter'), extensions: ['yaml', 'yml'] }
    ])
    if (!path) return
    importResult.value = await ipcApiService.importSettings(path)
    if (importResult.value.warnings.length) toast.warning(importResult.value.warnings.join('；'))
    toast.success(t('settings.transfer.imported'))
    emit('imported')
  } catch (cause) {
    toast.error(t('settings.transfer.importFailed', { message: messageOf(cause) }))
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.transfer-body {
  @apply flex flex-col gap-3;
}
.transfer-hint {
  @apply text-xs leading-5 text-gray-500;
}
.radio-row {
  @apply flex items-center gap-2 text-sm text-gray-700;
}
.radio-row input {
  @apply accent-blue-600;
}
.result-block {
  @apply flex flex-col gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2;
}
.result-title {
  @apply mr-2 text-xs font-medium text-gray-600;
}
.result-chips {
  @apply inline-flex flex-wrap gap-1;
}
.result-chip {
  @apply rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700;
}
.result-none {
  @apply text-xs text-gray-400;
}
.warnings {
  @apply flex flex-col gap-1 border-t border-gray-200 pt-2;
}
.warning-list {
  @apply m-0 list-disc pl-5 text-xs leading-5 text-amber-700;
}
.transfer-footer {
  @apply flex justify-end gap-2;
}
</style>