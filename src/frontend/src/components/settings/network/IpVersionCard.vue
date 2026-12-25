<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.dns.ipVersion.title') }}</header>
    <p class="card-hint">{{ t('settings.network.dns.ipVersion.hint') }}</p>
    <div class="flex flex-col gap-1.5">
      <GRadio
        v-for="option in options"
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
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GRadio from 'dingdong-ui/components/basic/GRadio.vue'
import { ipVersionOptions } from './authLabels'
import type { DnsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const { t } = useI18n()
const dns = injectNetworkSection<DnsSection>()
const options = computed(() => ipVersionOptions(t))
</script>

<style scoped src="./networkCards.css"></style>
