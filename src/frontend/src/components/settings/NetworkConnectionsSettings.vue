<template>
  <div class="network-settings">
    <PlatformAuthCard />
    <TimeoutCard />
    <UpstreamProxyCard />
    <SocksCard />

    <div class="actions">
      <GButton :disabled="!dirty" @click="reset">{{ t('settings.network.common.reset') }}</GButton>
      <GButton variant="primary" :loading="saving" :disabled="loading || !dirty" @click="save">
        {{ t('settings.network.common.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import PlatformAuthCard from './network/PlatformAuthCard.vue'
import TimeoutCard from './network/TimeoutCard.vue'
import UpstreamProxyCard from './network/UpstreamProxyCard.vue'
import SocksCard from './network/SocksCard.vue'
import { provideNetworkSection } from './network/networkContext'
import { useNetworkSection } from './network/useNetworkSection'

const { t } = useI18n()
const { loading, saving, dirty, form, save, reset } = useNetworkSection('connections')
provideNetworkSection(form)
</script>

<style scoped src="./network/networkCards.css"></style>
