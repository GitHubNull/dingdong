<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.http.redirects.title') }}</header>
    <p class="card-hint">{{ t('settings.network.http.redirects.hint') }}</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox v-model="redirects.status3xxLocation" :label="t('settings.network.http.redirects.status3xx')" />
      <GCheckbox v-model="redirects.refreshHeader" :label="t('settings.network.http.redirects.refreshHeader')" />
      <GCheckbox v-model="redirects.metaRefresh" :label="t('settings.network.http.redirects.metaRefresh')" />
      <GCheckbox v-model="redirects.javascriptDriven" :label="t('settings.network.http.redirects.javascript')" />
      <GCheckbox v-model="redirects.anyStatusLocation" :label="t('settings.network.http.redirects.anyStatus')" />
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
const redirects = section.redirects
</script>

<style scoped src="./networkCards.css"></style>
