<template>
  <section class="card">
    <header class="card-title">DNS 解析首选 IP 版本</header>
    <p class="card-hint">选择 DNS 查询时优先返回 IPv4 还是 IPv6 地址。</p>
    <div class="flex flex-col gap-1.5">
      <GRadio
        v-for="option in ipVersionOptions"
        :key="option.value"
        v-model="dns.preferredIpVersion"
        :value="option.value"
        name="dnspref"
        :label="option.label"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import GRadio from '@/components/ui/basic/GRadio.vue'
import { IP_VERSION_OPTIONS } from './authLabels'
import type { DnsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const dns = injectNetworkSection<DnsSection>()

const ipVersionOptions = IP_VERSION_OPTIONS
</script>

<style scoped src="./networkCards.css"></style>
