<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">Auto-pause attack（自动暂停）</h4>
    <p class="intr-section-desc">响应命中指定表达式时自动暂停攻击，可手动恢复。</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="autoPause.enabled"
        :disabled="running"
        @change="update({ enabled: ($event.target as HTMLInputElement).checked })"
      />
      Enable auto-pause
    </label>
    <template v-if="autoPause.enabled">
      <div class="intr-rule-row">
        <span class="intr-section-desc">Options:</span>
        <label class="intr-field-label">
          <input
            type="radio"
            :checked="autoPause.mode === 'appears'"
            :disabled="running"
            @change="update({ mode: 'appears' })"
          />
          表达式出现在响应中时暂停
        </label>
        <label class="intr-field-label">
          <input
            type="radio"
            :checked="autoPause.mode === 'missing'"
            :disabled="running"
            @change="update({ mode: 'missing' })"
          />
          表达式缺失时暂停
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
