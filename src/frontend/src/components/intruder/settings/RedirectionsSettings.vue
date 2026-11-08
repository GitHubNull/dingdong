<template>
  <section class="intr-setting-section">
    <h4 class="intr-section-heading">{{ t('intruder.setRedirections.title') }}</h4>
    <p class="intr-section-desc">{{ t('intruder.setRedirections.desc') }}</p>
    <label v-for="option in POLICY_OPTIONS" :key="option.value" class="intr-field-label">
      <input
        type="radio"
        name="intr-redirect-policy"
        :value="option.value"
        :checked="redirects.policy === option.value"
        :disabled="running"
        @change="selectPolicy(option.value)"
      />
      {{ option.label }}
    </label>
    <label class="intr-field-label" :class="{ 'opacity-50': redirects.policy === 'never' }">
      <input
        type="checkbox"
        :checked="redirects.processCookies"
        :disabled="running || redirects.policy === 'never'"
        @change="toggleProcessCookies"
      />
      {{ t('intruder.setRedirections.processCookies') }}
    </label>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { RedirectPolicy, RedirectsConfig } from '@/services/api'
import { useIntruderSettings } from '@/components/modules/composables/useIntruderSettings'

const { t } = useI18n()

defineProps<{ running: boolean }>()

const POLICY_OPTIONS = computed<{ value: RedirectPolicy; label: string }[]>(() => [
  { value: 'never', label: t('intruder.setRedirections.never') },
  { value: 'onSite', label: t('intruder.setRedirections.onSite') },
  { value: 'inScope', label: t('intruder.setRedirections.inScope') },
  { value: 'always', label: t('intruder.setRedirections.always') }
])

const settings = useIntruderSettings()
const redirects = settings.redirects

function selectPolicy(policy: RedirectPolicy) {
  redirects.value = { ...redirects.value, policy }
}

function toggleProcessCookies(event: Event) {
  redirects.value = {
    ...redirects.value,
    processCookies: (event.target as HTMLInputElement).checked
  } as RedirectsConfig
}
</script>

<style src="./intruder-settings.css"></style>
