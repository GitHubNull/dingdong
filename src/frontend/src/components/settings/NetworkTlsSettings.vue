<template>
  <div class="network-settings">
    <TlsNegotiationCard />
    <ClientCertCard />
    <ServerCertsCard />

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
import TlsNegotiationCard from './network/TlsNegotiationCard.vue'
import ClientCertCard from './network/ClientCertCard.vue'
import ServerCertsCard from './network/ServerCertsCard.vue'
import { provideClientCertStatuses, provideNetworkSection } from './network/networkContext'
import { useNetworkSection } from './network/useNetworkSection'

const { t } = useI18n()
const { loading, saving, dirty, clientCertStatuses, form, save, reset } = useNetworkSection('tls')
provideNetworkSection(form)
provideClientCertStatuses(clientCertStatuses)
</script>

<style scoped src="./network/networkCards.css"></style>
