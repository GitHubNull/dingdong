<template>
  <section class="card">
    <header class="card-title">{{ t('settings.network.tls.negotiation.title') }}</header>
    <p class="card-hint">{{ t('settings.network.tls.negotiation.hint') }}</p>

    <div class="field">
      <label class="field-label">{{ t('settings.network.tls.negotiation.trust') }}</label>
      <GCheckbox v-model="tls.verifyUpstreamTls" :label="t('settings.network.tls.negotiation.verify')" />
      <p v-if="!tls.verifyUpstreamTls" class="field-hint text-amber-600">
        {{ t('settings.network.tls.negotiation.verifyOffHint') }}
      </p>
      <p v-else class="field-hint">{{ t('settings.network.tls.negotiation.verifyOnHint') }}</p>
    </div>

    <div class="indent">
      <div class="flex flex-col gap-1.5">
        <GRadio
          v-for="option in negotiationOptions"
          :key="option.value"
          v-model="tls.negotiation"
          :value="option.value"
          name="tls-negotiation"
          :label="option.label"
        />
      </div>

      <div v-if="tls.negotiation === 'custom'" class="indent">
        <div class="flex items-center gap-6">
          <GCheckbox v-model="tls.custom.enableTls12" :label="t('settings.network.tls.negotiation.enableTls12')" />
          <GCheckbox v-model="tls.custom.enableTls13" :label="t('settings.network.tls.negotiation.enableTls13')" />
          <span class="field-hint">{{ t('settings.network.tls.negotiation.unsupportedVersions') }}</span>
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.tls.negotiation.suites13') }}</label>
          <div class="suite-grid">
            <GCheckbox
              v-for="name in tls13Suites"
              :key="name"
              :model-value="tls.custom.cipherSuites.includes(name)"
              :label="name"
              :disabled="!tls.custom.enableTls13"
              @update:model-value="(checked: boolean) => toggleSuite(name, checked)"
            />
          </div>
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.tls.negotiation.suites12') }}</label>
          <div class="suite-grid">
            <GCheckbox
              v-for="name in tls12Suites"
              :key="name"
              :model-value="tls.custom.cipherSuites.includes(name)"
              :label="name"
              :disabled="!tls.custom.enableTls12"
              @update:model-value="(checked: boolean) => toggleSuite(name, checked)"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="indent">
      <label class="field-label">{{ t('settings.network.tls.negotiation.workarounds') }}</label>
      <GCheckbox :model-value="false" disabled :label="t('settings.network.tls.negotiation.unsafeRenegotiation')" />
      <p class="field-hint">{{ t('settings.network.tls.negotiation.unsafeHint') }}</p>
      <GCheckbox v-model="tls.disableSessionResume" :label="t('settings.network.tls.negotiation.disableResume')" />
    </div>

    <div class="indent">
      <GCheckbox v-model="tls.disableSni" :label="t('settings.network.tls.negotiation.disableSni')" />
      <p class="field-hint">{{ t('settings.network.tls.negotiation.disableSniHint') }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GRadio from 'dingdong-ui/components/basic/GRadio.vue'
import { TLS12_SUITE_NAMES, TLS13_SUITE_NAMES, type TlsSection } from '@/services/api/networkTypes'
import { tlsNegotiationOptions } from './authLabels'
import { injectNetworkSection } from './networkContext'

const { t } = useI18n()
const tls = injectNetworkSection<TlsSection>()

const tls13Suites = TLS13_SUITE_NAMES
const tls12Suites = TLS12_SUITE_NAMES
const negotiationOptions = computed(() => tlsNegotiationOptions(t))

function toggleSuite(name: string, checked: unknown): void {
  const suites = tls.custom.cipherSuites
  const enabled = Boolean(checked)
  const index = suites.indexOf(name)
  if (enabled && index === -1) suites.push(name)
  if (!enabled && index >= 0) suites.splice(index, 1)
}
</script>

<style scoped src="./networkCards.css"></style>
<style scoped>
.suite-grid {
  @apply grid grid-cols-2 gap-1 mt-1;
}
</style>
