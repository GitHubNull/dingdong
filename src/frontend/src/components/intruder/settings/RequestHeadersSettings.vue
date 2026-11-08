<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setReqHeaders.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setReqHeaders.desc') }}</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.requestHeaders.value.updateContentLength"
        :disabled="running"
        @change="toggle('updateContentLength', $event)"
      />
      {{ t('intruder.setReqHeaders.updateContentLength') }}
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.requestHeaders.value.setConnection"
        :disabled="running"
        @change="toggle('setConnection', $event)"
      />
      {{ t('intruder.setReqHeaders.setConnection') }}
    </label>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()

function toggle(field: 'updateContentLength' | 'setConnection', event: Event) {
  settings.requestHeaders.value = {
    ...settings.requestHeaders.value,
    [field]: (event.target as HTMLInputElement).checked
  }
}
</script>

<style src="./intruder-settings.css"></style>
