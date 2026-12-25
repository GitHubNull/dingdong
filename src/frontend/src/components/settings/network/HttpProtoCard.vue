<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.http.proto.title') }}</header>
    <p class="card-hint">{{ t('settings.network.http.proto.hint') }}</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox v-model="section.http1.useKeepAlive" :label="t('settings.network.http.proto.keepAlive')" />
      <GCheckbox v-model="section.http2.prefer" :label="t('settings.network.http.proto.http2')" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import type { HttpSection } from '@/services/api/networkTypes'
import { injectNetworkSection } from './networkContext'

const { t } = useI18n()
const section = injectNetworkSection<HttpSection>()
</script>

<style scoped src="./networkCards.css"></style>
