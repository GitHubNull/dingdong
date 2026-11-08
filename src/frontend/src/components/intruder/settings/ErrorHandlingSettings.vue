<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setErrorHandling.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setErrorHandling.desc') }}</p>
    <label class="intr-field-label">
      {{ t('intruder.setErrorHandling.retries') }}
      <input
        class="intr-field-input w-16"
        type="number"
        min="0"
        max="10"
        :value="settings.errorHandling.value.retries"
        :disabled="running"
        @input="updateRetries"
      />
    </label>
    <label class="intr-field-label">
      {{ t('intruder.setErrorHandling.retryPauseMs') }}
      <input
        class="intr-field-input w-20"
        type="number"
        min="0"
        step="100"
        :value="settings.errorHandling.value.retryPauseMs"
        :disabled="running"
        @input="updatePause"
      />
    </label>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()

function updateRetries(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) {
    settings.errorHandling.value = {
      ...settings.errorHandling.value,
      retries: Math.max(0, Math.min(10, Math.trunc(value)))
    }
  }
}

function updatePause(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) {
    settings.errorHandling.value = {
      ...settings.errorHandling.value,
      retryPauseMs: Math.max(0, value)
    }
  }
}
</script>

<style src="./intruder-settings.css"></style>
