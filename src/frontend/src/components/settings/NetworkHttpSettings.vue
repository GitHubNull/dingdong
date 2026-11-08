<template>
  <div class="network-settings">
    <RedirectTypesCard />
    <StreamingCard />
    <Status100Card />
    <HttpProtoCard />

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
import RedirectTypesCard from './network/RedirectTypesCard.vue'
import StreamingCard from './network/StreamingCard.vue'
import Status100Card from './network/Status100Card.vue'
import HttpProtoCard from './network/HttpProtoCard.vue'
import { provideNetworkSection } from './network/networkContext'
import { useNetworkSection } from './network/useNetworkSection'

const { loading, saving, dirty, form, save, reset } = useNetworkSection('http')
provideNetworkSection(form)
</script>

<style scoped src="./network/networkCards.css"></style>
