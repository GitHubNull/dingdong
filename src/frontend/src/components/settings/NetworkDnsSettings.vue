<template>
  <div class="network-settings">
    <IpVersionCard />
    <DnsOverridesCard />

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
import IpVersionCard from './network/IpVersionCard.vue'
import DnsOverridesCard from './network/DnsOverridesCard.vue'
import { provideNetworkSection } from './network/networkContext'
import { useNetworkSection } from './network/useNetworkSection'

const { loading, saving, dirty, form, save, reset } = useNetworkSection('dns')
provideNetworkSection(form)
</script>

<style scoped src="./network/networkCards.css"></style>
