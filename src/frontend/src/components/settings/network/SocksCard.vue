<template>
  <section class="card">
    <header class="card-title">SOCKS 代理</header>
    <p class="card-hint">
      在 TCP 层对所有出站通信启用 SOCKS 代理；若同时配置了上游 HTTP 代理规则，到上游代理的连接也将经由 SOCKS 发送。仅支持 SOCKS5。
    </p>
    <div class="row">
      <GCheckbox v-model="socks.enabled" label="使用 SOCKS 代理（Use SOCKS proxy）" />
    </div>
    <div v-if="socks.enabled" class="indent">
      <div class="grid-2">
        <div class="field">
          <label class="field-label">SOCKS 代理主机</label>
          <GInput v-model="socks.host" size="sm" placeholder="如 127.0.0.1" />
        </div>
        <div class="field">
          <label class="field-label">SOCKS 代理端口</label>
          <GNumberInput v-model="socks.port" :min="0" :max="65535" size="small" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">用户名</label>
          <GInput v-model="socks.username" size="sm" />
        </div>
        <div class="field">
          <label class="field-label">密码</label>
          <GInput v-model="socks.password" size="sm" type="password" />
        </div>
      </div>
      <div class="row">
        <GCheckbox
          v-model="socks.dnsOverSocks"
          label="通过 SOCKS 代理进行 DNS 解析（Do DNS lookups over SOCKS proxy）"
        />
      </div>
      <div class="field">
        <label class="field-label">绕过 SOCKS 代理的主机（每行一条，支持 * 与 ? 通配）</label>
        <GTextarea
          v-model="bypassText"
          size="sm"
          :rows="5"
          placeholder="如&#10;localhost&#10;*.internal.corp"
        />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GTextarea from '@/components/ui/basic/GTextarea.vue'
import type { ConnectionsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const section = injectNetworkSection<ConnectionsSection>()
const socks = section.socks

const bypassText = computed({
  get: () => socks.bypassHosts.join('\n'),
  set: (value: string | number) => {
    socks.bypassHosts = String(value)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
  }
})
</script>

<style scoped src="./networkCards.css"></style>
