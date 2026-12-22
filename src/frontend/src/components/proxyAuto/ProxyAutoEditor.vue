<template>
  <div class="proxy-auto-editor">
    <GTabs v-model="activeTab" :tabs="tabs" compact class="editor-tabs">
      <div class="editor-body">
        <ResponseModsTab
          v-if="activeTab === 'responseMods'"
          :mods="draft.responseMods"
          @update:mods="draft.responseMods = $event"
        />
        <HttpRulesTab
          v-else-if="activeTab === 'http'"
          :rules="draft.httpRules"
          :selected-id="selectedIds.http"
          :http-only-in-scope="draft.httpOnlyInScope"
          @update:rules="draft.httpRules = $event"
          @update:selectedId="selectedIds.http = $event"
          @update:only-in-scope="draft.httpOnlyInScope = $event"
          @import="emit('import')"
        />
        <WsRulesTab
          v-else-if="activeTab === 'ws'"
          :rules="draft.wsRules"
          :selected-id="selectedIds.ws"
          :ws-only-in-scope="draft.wsOnlyInScope"
          @update:rules="draft.wsRules = $event"
          @update:selectedId="selectedIds.ws = $event"
          @update:only-in-scope="draft.wsOnlyInScope = $event"
          @import="emit('import')"
        />
        <MiscTab
          v-else-if="activeTab === 'misc'"
          :misc="draft.misc"
          @update:misc="draft.misc = $event"
        />
        <TlsTab
          v-else
          :entries="draft.tlsPassthrough"
          :selected-id="selectedIds.tls"
          :tls-auto-add-on-failure="draft.tlsAutoAddOnFailure"
          :tls-apply-to-out-of-scope="draft.tlsApplyToOutOfScope"
          @update:entries="draft.tlsPassthrough = $event"
          @update:selectedId="selectedIds.tls = $event"
          @update:auto-add="draft.tlsAutoAddOnFailure = $event"
          @update:apply-out-of-scope="draft.tlsApplyToOutOfScope = $event"
        />
      </div>
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import ResponseModsTab from './ResponseModsTab.vue'
import HttpRulesTab from './HttpRulesTab.vue'
import WsRulesTab from './WsRulesTab.vue'
import MiscTab from './MiscTab.vue'
import TlsTab from './TlsTab.vue'
import type { ProxyAutoConfig } from '@/services/api'
import { useProxyAutoEditor } from './useProxyAutoEditor'

const props = defineProps<{
  config: ProxyAutoConfig
}>()

const emit = defineEmits<{
  import: []
}>()

const { t } = useI18n()

const { draft, reset, snapshot, restoreDefaultHttpRules } = useProxyAutoEditor(() => props.config)

const activeTab = ref('responseMods')
const selectedIds = reactive({ http: '', ws: '', tls: '' })

const tabs = computed(() => [
  { name: 'responseMods', label: t('proxyAuto.tabs.responseMods') },
  { name: 'http', label: t('proxyAuto.tabs.http') },
  { name: 'ws', label: t('proxyAuto.tabs.ws') },
  { name: 'misc', label: t('proxyAuto.tabs.misc') },
  { name: 'tls', label: t('proxyAuto.tabs.tls') }
])

watch(
  () => props.config,
  () => {
    selectedIds.http = ''
    selectedIds.ws = ''
    selectedIds.tls = ''
  }
)

defineExpose({
  reset,
  snapshot,
  restoreDefaultHttpRules
})
</script>

<style scoped>
.proxy-auto-editor {
  @apply h-full min-h-0;
}
.editor-tabs {
  @apply h-full;
}
.editor-tabs :deep(.g-tabs__content) {
  @apply overflow-hidden;
}
.editor-body {
  @apply h-full min-h-0 flex flex-col;
}
</style>
