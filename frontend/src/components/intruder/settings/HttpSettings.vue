<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">HTTP（连接设置）</h4>
    <p class="intr-section-desc">攻击请求的连接层行为（未开启 override 时使用重放器默认连接）。</p>
    <label class="intr-field-label">
      <input
        type="checkbox"
        :checked="http.override"
        :disabled="running"
        @change="toggle('override', $event)"
      />
      Override HTTP settings for attack
    </label>
    <template v-if="http.override">
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="http.reuseHttp1Connections"
          :disabled="running"
          @change="toggle('reuseHttp1Connections', $event)"
        />
        Reuse HTTP/1.1 connections（关闭则每请求新建连接，对齐 Burp「HTTP/1 connection reuse」）
      </label>
      <label class="intr-field-label">
        <input
          type="checkbox"
          :checked="http.preferHttp2"
          :disabled="running"
          @change="toggle('preferHttp2', $event)"
        />
        Prefer HTTP/2（近似实现：使用默认 ALPN 协商，不强制禁用 HTTP/1.1）
      </label>
    </template>
  </section>
</template>

<script setup lang="ts">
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
