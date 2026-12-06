<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setAutoPause.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setAutoPause.desc') }}</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="autoPause.enabled"
        :disabled="running"
        @change="update({ enabled: ($event.target as HTMLInputElement).checked })"
      />
      {{ t('intruder.setAutoPause.enable') }}
    </label>
    <template v-if="autoPause.enabled">
      <div class="intr-rule-row">
        <span class="intr-section-desc">{{ t('intruder.setAutoPause.options') }}</span>
        <label class="intr-field-label">
          <input
            type="radio"
            :checked="autoPause.mode === 'appears'"
            :disabled="running"
            @change="update({ mode: 'appears' })"
          />
          {{ t('intruder.setAutoPause.modeAppears') }}
        </label>
        <label class="intr-field-label">
          <input
            type="radio"
            :checked="autoPause.mode === 'missing'"
            :disabled="running"
            @change="update({ mode: 'missing' })"
          />
          {{ t('intruder.setAutoPause.modeMissing') }}
        </label>
      </div>
      <ExpressionListEditor
        :items="autoPause.expressions"
        :match-type="autoPause.matchType"
        :case-sensitive="autoPause.caseSensitive"
        :running="running"
        @update:items="update({ expressions: $event })"
        @update:match-type="update({ matchType: $event })"
        @update:case-sensitive="update({ caseSensitive: $event })"
      />
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import type { AutoPauseConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

import ExpressionListEditor from './ExpressionListEditor.vue'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()
const autoPause = settings.autoPause

function update(patch: Partial<AutoPauseConfig>) {
  autoPause.value = { ...autoPause.value, ...patch }
}
</script>

<style src="./intruder-settings.css"></style>
