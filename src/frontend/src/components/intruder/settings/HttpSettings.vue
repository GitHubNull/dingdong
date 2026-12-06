<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setHttp.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setHttp.desc') }}</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="http.override"
        :disabled="running"
        @change="toggle('override', $event)"
      />
      {{ t('intruder.setHttp.override') }}
    </label>
    <template v-if="http.override">
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="http.reuseHttp1Connections"
          :disabled="running"
          @change="toggle('reuseHttp1Connections', $event)"
        />
        {{ t('intruder.setHttp.reuseHttp1') }}
      </label>
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="http.preferHttp2"
          :disabled="running"
          @change="toggle('preferHttp2', $event)"
        />
        {{ t('intruder.setHttp.preferHttp2') }}
      </label>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import type { HttpConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()
const http = settings.http

function toggle(field: keyof HttpConfig, event: Event) {
  http.value = { ...http.value, [field]: (event.target as HTMLInputElement).checked }
}
</script>

<style src="./intruder-settings.css"></style>
