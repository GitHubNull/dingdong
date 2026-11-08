<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setAttackResults.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setAttackResults.desc') }}</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.storeRequests"
        :disabled="running"
        @change="toggle('storeRequests', $event)"
      />
      {{ t('intruder.setAttackResults.storeRequests') }}
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.storeResponses"
        :disabled="running"
        @change="toggle('storeResponses', $event)"
      />
      {{ t('intruder.setAttackResults.storeResponses') }}
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.baseline"
        :disabled="running"
        @change="toggle('baseline', $event)"
      />
      {{ t('intruder.setAttackResults.baseline') }}
    </label>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()

function toggle(field: 'storeRequests' | 'storeResponses' | 'baseline', event: Event) {
  settings.attackResults.value = {
    ...settings.attackResults.value,
    [field]: (event.target as HTMLInputElement).checked
  }
}
</script>

<style src="./intruder-settings.css"></style>
