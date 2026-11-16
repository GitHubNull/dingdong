<template>
  <div class="backup-settings">
    <section class="card">
      <header class="card-title">{{ t('settings.projectBackup.title') }}</header>
      <p class="card-desc">{{ t('settings.projectBackup.desc') }}</p>

      <div class="row">
        <span class="row-label">{{ t('settings.projectBackup.enable') }}</span>
        <GSwitch v-model="form.enabled" size="small" />
      </div>
      <p class="field-hint enable-hint">{{ t('settings.projectBackup.enableHint') }}</p>

      <div class="field">
        <label class="field-label">{{ t('settings.projectBackup.interval') }}</label>
        <div class="interval-row">
          <GNumberInput
            v-model="form.intervalMinutes"
            :min="MIN_BACKUP_MINUTES"
            :max="MAX_BACKUP_MINUTES"
            :precision="0"
            :disabled="!form.enabled"
            size="small"
          />
          <span class="interval-unit">{{ t('settings.projectBackup.intervalUnit') }}</span>
        </div>
        <p class="field-hint">{{ t('settings.projectBackup.intervalHint') }}</p>
      </div>

      <div class="field">
        <span class="field-label">{{ t('settings.projectBackup.path') }}</span>
        <code class="path-value">{{ backupPath || '—' }}</code>
        <p class="field-hint">{{ t('settings.projectBackup.pathHint') }}</p>
      </div>

      <div v-if="temporary" class="temp-banner">
        {{ t('settings.projectBackup.tempHint') }}
      </div>
    </section>

    <div class="actions">
      <GButton variant="primary" :loading="saving" :disabled="loading" @click="save">
        {{ t('settings.projectBackup.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import GButton from '@/components/ui/basic/GButton.vue'
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import {
  MAX_BACKUP_MINUTES,
  MIN_BACKUP_MINUTES,
  useProjectBackupSettings
} from './projectBackup/useProjectBackupSettings'

const { t } = useI18n()
const { loading, saving, form, temporary, backupPath, save } = useProjectBackupSettings()
</script>

<style scoped>
.backup-settings {
  @apply max-w-[860px] mx-auto space-y-4 p-2;
}
.card {
  @apply bg-white border border-gray-200 rounded-lg p-3;
}
.card-title {
  @apply text-sm font-semibold text-gray-800 mb-1;
}
.card-desc {
  @apply text-xs text-gray-500 mb-3;
}
.row {
  @apply flex items-center gap-3 py-1.5;
}
.row-label {
  @apply w-28 shrink-0 text-xs font-medium text-gray-700;
}
.field {
  @apply flex flex-col gap-1 mt-3;
}
.field-label {
  @apply text-xs font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-400;
}
.enable-hint {
  @apply mb-1;
}
.interval-row {
  @apply flex items-center gap-2;
}
.interval-unit {
  @apply text-xs text-gray-500;
}
.path-value {
  @apply block rounded border border-gray-100 bg-gray-50 px-2 py-1 text-xs text-gray-600;
  word-break: break-all;
}
.temp-banner {
  @apply mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700;
}
.actions {
  @apply flex justify-end;
}
</style>
