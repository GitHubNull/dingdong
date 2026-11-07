<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">Grep - Match（响应标志匹配）</h4>
    <p class="intr-section-desc">结果表为每个表达式生成一列，标记响应中是否命中。</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="grep.match.length > 0"
        :disabled="running"
        @change="toggleEnabled"
      />
      Flag responses matching these expressions:
    </label>
    <ExpressionListEditor
      v-if="grep.match.length > 0"
      :items="grep.match"
      :match-type="grep.matchType ?? 'simpleString'"
      :case-sensitive="grep.caseSensitive ?? false"
      :running="running"
      @update:items="update({ match: $event })"
      @update:match-type="update({ matchType: $event })"
      @update:case-sensitive="update({ caseSensitive: $event })"
    />
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="grep.excludeHttpHeaders ?? false"
        :disabled="running"
        @change="update({ excludeHttpHeaders: ($event.target as HTMLInputElement).checked })"
      />
      Exclude HTTP headers（只匹配响应正文）
    </label>
  </section>
</template>

<script setup lang="ts">
import type { GrepConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

import ExpressionListEditor from './ExpressionListEditor.vue'

defineProps<{ running: boolean }>()

const settings = useIntruderSettings()
const grep = settings.grep

function update(patch: Partial<GrepConfig>) {
  grep.value = { ...grep.value, ...patch }
}

function toggleEnabled(event: Event) {
  const enabled = (event.target as HTMLInputElement).checked
  if (enabled && grep.value.match.length === 0) {
    update({ match: ['not found', 'unknown', 'uid=', 'c:\\', 'varchar'] })
  } else if (!enabled) {
    update({ match: [] })
  }
}
</script>

<style src="./intruder-settings.css"></style>
