<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.conn.socks.title') }}</header>
    <p class="card-hint">{{ t('settings.network.conn.socks.hint') }}</p>
    <div class="row">
      <GCheckbox v-model="socks.enabled" :label="t('settings.network.conn.socks.enable')" />
    </div>
    <div v-if="socks.enabled" class="indent">
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.socks.host') }}</label>
          <GInput v-model="socks.host" size="sm" :placeholder="t('settings.network.conn.socks.hostPlaceholder')" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.socks.port') }}</label>
          <GNumberInput v-model="socks.port" :min="0" :max="65535" size="small" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.socks.username') }}</label>
          <GInput v-model="socks.username" size="sm" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.socks.password') }}</label>
          <GInput v-model="socks.password" size="sm" type="password" />
        </div>
      </div>
      <div class="row">
        <GCheckbox v-model="socks.dnsOverSocks" :label="t('settings.network.conn.socks.dnsOverSocks')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.socks.bypass') }}</label>
        <GTextarea v-model="bypassText" size="sm" :rows="5" :placeholder="t('settings.network.conn.socks.bypassPlaceholder')" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import type { ConnectionsSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const { t } = useI18n()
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
