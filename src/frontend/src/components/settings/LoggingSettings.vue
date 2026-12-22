<template>
  <div class="logging-settings">
    <section class="card">
      <header class="card-title">{{ t('settings.logging.targetTitle') }}</header>
      <div class="row">
        <span class="row-label">{{ t('settings.logging.db') }}</span>
        <span class="row-hint">{{ t('settings.logging.dbHint') }}</span>
      </div>
      <div class="row">
        <span class="row-label">{{ t('settings.logging.file') }}</span>
        <GSwitch v-model="form.fileEnabled" size="small" />
      </div>
      <div v-if="form.fileEnabled" class="indent">
        <div class="field">
          <label class="field-label">{{ t('settings.logging.dir') }}</label>
          <GInput
            v-model="form.fileDir"
            size="sm"
            :placeholder="t('settings.logging.dirPlaceholder')"
          />
        </div>
        <div class="grid-2">
          <div class="field">
            <label class="field-label">{{ t('settings.logging.prefix') }}</label>
            <GInput v-model="form.filePrefix" size="sm" placeholder="dingdong" />
          </div>
          <div class="field">
            <label class="field-label">{{ t('settings.logging.dateFormat') }}</label>
            <GInput v-model="form.fileDateFormat" size="sm" placeholder="%Y-%m-%d" />
          </div>
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.logging.rotation') }}</label>
          <GSelect v-model="form.fileRotation" size="small" :options="rotationSelectOptions" />
          <p class="field-hint">{{ t('settings.logging.rotationHint') }}</p>
        </div>
      </div>
    </section>

    <section class="card">
      <header class="card-title">{{ t('settings.logging.formatTitle') }}</header>
      <div class="field">
        <label class="field-label">{{ t('settings.logging.timeFormat') }}</label>
        <div class="flex items-center gap-2">
          <GSelect
            v-model="timeFormatPreset"
            size="small"
            class="flex-1"
            :options="presetSelectOptions"
          />
        </div>
        <GInput v-model="form.timeFormat" size="sm" class="mt-1.5" placeholder="%Y-%m-%d %H:%M:%S.%.5f" />
        <p class="field-hint">{{ t('settings.logging.timeFormatHint', { example: timeFormatExample }) }}</p>
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.logging.dbLimit') }}</label>
        <GNumberInput
          v-model="form.dbLimit"
          :min="1000"
          :max="10000000"
          :step="1000"
          size="small"
        />
        <p class="field-hint">{{ t('settings.logging.dbLimitHint') }}</p>
      </div>
    </section>

    <div class="actions">
      <GButton variant="primary" :loading="saving" :disabled="loading" @click="save">
        {{ t('settings.logging.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'

const { t } = useI18n()
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import {
  rotationOptions,
  sampleTimeFormat,
  timeFormatPresetOptions,
  useLoggingSettings
} from './logging/useLoggingSettings'

const { loading, saving, form, save } = useLoggingSettings()

const rotationSelectOptions = rotationOptions(t)

const presetSelectOptions = computed(() => [
  ...timeFormatPresetOptions(t),
  { value: 'custom', label: t('settings.logging.customFormat') }
])

const CUSTOM = 'custom'

const timeFormatPreset = computed({
  get: () =>
    timeFormatPresetOptions(t).some((preset) => preset.value === form.timeFormat) ? form.timeFormat : CUSTOM,
  set: (value: string | number) => {
    if (value !== CUSTOM) form.timeFormat = String(value)
  }
})

const timeFormatExample = computed(() => sampleTimeFormat(form.timeFormat))
</script>

<style scoped>
.logging-settings {
  @apply space-y-4;
}
.card {
  @apply bg-white border border-gray-200 rounded-lg p-3;
}
.card-title {
  @apply text-sm font-semibold text-gray-800 mb-2;
}
.row {
  @apply flex items-center gap-3 py-1.5;
}
.row-label {
  @apply w-28 shrink-0 text-xs font-medium text-gray-700;
}
.row-hint {
  @apply text-xs text-gray-400;
}
.indent {
  @apply mt-1 mb-1 pt-2 border-t border-dashed border-gray-100 space-y-2.5;
}
.grid-2 {
  @apply grid grid-cols-2 gap-2.5;
}
.field {
  @apply flex flex-col gap-1;
}
.field-label {
  @apply text-xs font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-400;
}
.actions {
  @apply flex justify-end;
}
</style>
