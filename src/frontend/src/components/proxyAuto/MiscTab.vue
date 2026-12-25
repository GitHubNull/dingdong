<template>
  <div class="misc-tab">
    <div class="section-header">
      <div class="section-heading">
        <h4>{{ t('proxyAuto.misc.sectionTitle') }}</h4>
        <p>{{ t('proxyAuto.misc.sectionHint') }}</p>
      </div>
    </div>

    <div class="switch-list">
      <div v-for="item in switchItems" :key="item.key" class="switch-row">
        <div class="switch-text">
          <h4>{{ t(item.titleKey) }}</h4>
          <p>{{ t(item.hintKey) }}</p>
        </div>
        <GSwitch
          :model-value="misc[item.key]"
          @update:model-value="setSwitch(item.key, $event)"
        />
      </div>
      <div class="switch-row switch-row--note">
        <div class="switch-text">
          <h4>{{ t('proxyAuto.misc.keepAliveTitle') }}</h4>
          <p>{{ t('proxyAuto.misc.keepAliveHint') }}</p>
        </div>
        <span class="readonly-tag">{{ t('proxyAuto.misc.managedInNetwork') }}</span>
      </div>
      <div class="switch-row switch-row--note">
        <div class="switch-text">
          <h4>{{ t('proxyAuto.misc.acceptEncodingTitle') }}</h4>
          <p>{{ t('proxyAuto.misc.acceptEncodingHint') }}</p>
        </div>
        <span class="readonly-tag">{{ t('proxyAuto.misc.alwaysSupported') }}</span>
      </div>
      <div class="switch-row switch-row--note">
        <div class="switch-text">
          <h4>{{ t('proxyAuto.misc.http10UpstreamTitle') }}</h4>
          <p>{{ t('proxyAuto.misc.http10UpstreamHint') }}</p>
        </div>
        <span class="readonly-tag">{{ t('proxyAuto.misc.notAvailable') }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import type { ProxyAutoMiscConfig } from '@/services/api'

const props = defineProps<{
  misc: ProxyAutoMiscConfig
}>()

const emit = defineEmits<{
  'update:misc': [value: ProxyAutoMiscConfig]
}>()

const { t } = useI18n()

const setSwitch = (key: keyof ProxyAutoMiscConfig, value: boolean) => {
  emit('update:misc', { ...props.misc, [key]: value })
}

const switchItems: Array<{ key: keyof ProxyAutoMiscConfig; titleKey: string; hintKey: string }> = [
  { key: 'http10ResponsesToClient', titleKey: 'proxyAuto.misc.switches.http10ResponsesToClient', hintKey: 'proxyAuto.misc.switches.http10ResponsesToClientHint' },
  { key: 'setConnectionCloseOnResponse', titleKey: 'proxyAuto.misc.switches.setConnectionCloseOnResponse', hintKey: 'proxyAuto.misc.switches.setConnectionCloseOnResponseHint' },
  { key: 'setConnectionHeaderOnRequests', titleKey: 'proxyAuto.misc.switches.setConnectionHeaderOnRequests', hintKey: 'proxyAuto.misc.switches.setConnectionHeaderOnRequestsHint' },
  { key: 'stripProxyHeaders', titleKey: 'proxyAuto.misc.switches.stripProxyHeaders', hintKey: 'proxyAuto.misc.switches.stripProxyHeadersHint' },
  { key: 'stripWebsocketExtensions', titleKey: 'proxyAuto.misc.switches.stripWebsocketExtensions', hintKey: 'proxyAuto.misc.switches.stripWebsocketExtensionsHint' },
  { key: 'unpackRequests', titleKey: 'proxyAuto.misc.switches.unpackRequests', hintKey: 'proxyAuto.misc.switches.unpackRequestsHint' },
  { key: 'unpackResponses', titleKey: 'proxyAuto.misc.switches.unpackResponses', hintKey: 'proxyAuto.misc.switches.unpackResponsesHint' },
  { key: 'suppressErrorMessages', titleKey: 'proxyAuto.misc.switches.suppressErrorMessages', hintKey: 'proxyAuto.misc.switches.suppressErrorMessagesHint' },
  { key: 'skipProxyHistory', titleKey: 'proxyAuto.misc.switches.skipProxyHistory', hintKey: 'proxyAuto.misc.switches.skipProxyHistoryHint' },
  { key: 'skipProxyHistoryOutOfScope', titleKey: 'proxyAuto.misc.switches.skipProxyHistoryOutOfScope', hintKey: 'proxyAuto.misc.switches.skipProxyHistoryOutOfScopeHint' }
]
</script>

<style scoped>
.misc-tab {
  @apply h-full min-h-0 overflow-y-auto;
}
.section-header {
  @apply flex items-start justify-between gap-4 px-4 py-3 border-b border-gray-200;
}
.section-heading h4 {
  @apply text-sm font-semibold text-gray-800;
}
.section-heading p {
  @apply text-xs text-gray-500 mt-1;
}
.switch-list {
  @apply divide-y divide-gray-100;
}
.switch-row {
  @apply flex items-start justify-between gap-4 px-4 py-2.5;
}
.switch-text h4 {
  @apply text-sm font-medium text-gray-700;
}
.switch-text p {
  @apply text-xs text-gray-500 mt-0.5;
}
.switch-row--note {
  @apply bg-gray-50;
}
.readonly-tag {
  @apply shrink-0 text-xs text-gray-400 mt-1;
}
</style>
