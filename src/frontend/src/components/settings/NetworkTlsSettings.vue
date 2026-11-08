<template>
  <div class="network-settings">
    <TlsNegotiationCard />
    <ClientCertCard />

    <div class="actions">
      <GButton :disabled="!dirty" @click="reset">重置</GButton>
      <GButton variant="primary" :loading="saving" :disabled="loading || !dirty" @click="save">
        保存配置
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import GButton from '@/components/ui/basic/GButton.vue'
import TlsNegotiationCard from './network/TlsNegotiationCard.vue'
import ClientCertCard from './network/ClientCertCard.vue'
import { provideNetworkSection } from './network/networkContext'
import { useNetworkSection } from './network/useNetworkSection'

const { loading, saving, dirty, form, save, reset } = useNetworkSection('tls')
provideNetworkSection(form)
</script>

<style scoped src="./network/networkCards.css"></style>
