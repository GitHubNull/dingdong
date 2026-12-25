<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.conn.timeout.title') }}</header>
    <p class="card-hint">{{ t('settings.network.conn.timeout.hint') }}</p>
    <div class="grid-2">
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.timeout.connect') }}</label>
        <GNumberInput v-model="timeouts.connect" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.timeout.normal') }}</label>
        <GNumberInput v-model="timeouts.normal" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.timeout.openEnded') }}</label>
        <GNumberInput v-model="timeouts.openEnded" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.timeout.dnsResolution') }}</label>
        <GNumberInput v-model="timeouts.dnsResolution" :min="0" :max="86400" size="small" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.timeout.failedDns') }}</label>
        <GNumberInput v-model="timeouts.failedDns" :min="0" :max="86400" size="small" />
      </div>
    </div>
    <p class="field-hint mt-1">{{ t('settings.network.conn.timeout.help') }}</p>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import type { ConnectionsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const { t } = useI18n()
const section = injectNetworkSection<ConnectionsSection>()
const timeouts = section.timeouts
</script>

<style scoped src="./networkCards.css"></style>
