<template>
  <section class="card">
    <header class="card-title">超时</header>
    <p class="card-hint">用于各种网络任务的超时时间，单位为秒；设为 0 表示该项永不超时。</p>
    <div class="grid-2">
      <div class="field">
        <label class="field-label">连接（Connect）</label>
        <GNumberInput v-model="timeouts.connect" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">常规请求（Normal）</label>
        <GNumberInput v-model="timeouts.normal" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">开放式响应（Open-ended）</label>
        <GNumberInput v-model="timeouts.openEnded" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">域名解析（DNS resolution）</label>
        <GNumberInput v-model="timeouts.dnsResolution" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">失败的域名解析缓存（Failed DNS）</label>
        <GNumberInput v-model="timeouts.failedDns" :min="0" :max="86400" size="small" />
      </div>
    </div>
    <p class="field-hint mt-1">
      「失败的域名解析缓存」表示解析失败的负缓存保留时长；流式（开放式）响应用独立的空闲超时。
    </p>
  </section>
</template>

<script setup lang="ts">
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import type { ConnectionsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const section = injectNetworkSection<ConnectionsSection>()
const timeouts = section.timeouts
</script>

<style scoped src="./networkCards.css"></style>
