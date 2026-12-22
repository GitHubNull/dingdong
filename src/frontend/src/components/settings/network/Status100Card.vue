<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.http.status100.title') }}</header>
    <p class="card-hint">{{ t('settings.network.http.status100.hint') }}</p>
    <div class="flex flex-col gap-1.5">
      <GCheckbox v-model="status100.understand" :label="t('settings.network.http.status100.understand')" />
      <GCheckbox v-model="status100.removeExpectHeader" :label="t('settings.network.http.status100.removeExpect')" />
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
const status100 = section.status100
</script>

<style scoped src="./networkCards.css"></style>
