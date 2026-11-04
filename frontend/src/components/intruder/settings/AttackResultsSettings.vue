<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">Attack results（攻击结果）</h4>
    <p class="intr-section-desc">控制结果表中收集的信息（关闭可显著降低内存占用）。</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.storeRequests"
        :disabled="running"
        @change="toggle('storeRequests', $event)"
      />
      Store requests（结果行携带原始请求报文）
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.storeResponses"
        :disabled="running"
        @change="toggle('storeResponses', $event)"
      />
      Store responses（结果行携带响应正文）
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.attackResults.value.baseline"
        :disabled="running"
        @change="toggle('baseline', $event)"
      />
      Make unmodified baseline request（先发送未修改的原始请求作对照）
    </label>
  </section>
</template>

<script setup lang="ts">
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
