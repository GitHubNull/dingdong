<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setGrepPayloads.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setGrepPayloads.desc') }}</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="grepPayloads.enabled"
        :disabled="running"
        @change="toggle('enabled', $event)"
      />
      {{ t('intruder.setGrepPayloads.flagReflected') }}
    </label>
    <template v-if="grepPayloads.enabled">
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="grepPayloads.caseSensitive"
          :disabled="running"
          @change="toggle('caseSensitive', $event)"
        />
        {{ t('intruder.setGrepPayloads.caseSensitive') }}
      </label>
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="grepPayloads.excludeHttpHeaders"
          :disabled="running"
          @change="toggle('excludeHttpHeaders', $event)"
        />
        {{ t('intruder.setGrepPayloads.excludeHeaders') }}
      </label>
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="grepPayloads.matchPreUrlEncoded"
          :disabled="running"
          @change="toggle('matchPreUrlEncoded', $event)"
        />
        {{ t('intruder.setGrepPayloads.matchPreEncoded') }}
      </label>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import type { GrepPayloadsConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()
const grepPayloads = settings.grepPayloads

function toggle(field: keyof GrepPayloadsConfig, event: Event) {
  grepPayloads.value = {
    ...grepPayloads.value,
    [field]: (event.target as HTMLInputElement).checked
  }
}
</script>

<style src="./intruder-settings.css"></style>
