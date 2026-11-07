<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">Request headers（请求头）</h4>
    <p class="intr-section-desc">控制攻击期间是否自动维护请求头。</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.requestHeaders.value.updateContentLength"
        :disabled="running"
        @change="toggle('updateContentLength', $event)"
      />
      Update Content-Length header（自动重算正文长度）
    </label>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="settings.requestHeaders.value.setConnection"
        :disabled="running"
        @change="toggle('setConnection', $event)"
      />
      Set Connection header（每个请求发送 Connection: close）
    </label>
  </section>
</template>

<script setup lang="ts">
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
