<template>
  <div class="authz-panel">
    <div v-if="!loaded && loading" class="panel-loading">
      <GLoading size="small" />
      <span>{{ t('authz.loading') }}</span>
    </div>

    <GTabs v-else v-model="tab" :tabs="tabs" compact class="authz-tabs">
      <!-- 测试：对标 repeaterManger 主页（基准报文表 + 越权记录 + 报文编辑区） -->
      <AuthzTestTab v-if="tab === 'test'" />
      <AuthzRunConfigTab v-else-if="tab === 'runConfig'" />
      <AuthzRulePanel v-else-if="tab === 'rules'" />
      <AuthzScopeTab v-else-if="tab === 'scope'" />
      <AuthzDedupTab v-else-if="tab === 'dedup'" />
      <AuthzApiRulesTab v-else-if="tab === 'apiRules'" />
      <AuthzReplayTab v-else-if="tab === 'replay'" />
      <AuthzTestInfoTab v-else-if="tab === 'testInfo'" />
      <AuthzReportTab v-else />
    </GTabs>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import GLoading from 'dingdong-ui/components/feedback/GLoading.vue'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import AuthzTestTab from '@/components/authz/AuthzTestTab.vue'
import AuthzRunConfigTab from '@/components/authz/AuthzRunConfigTab.vue'
import AuthzRulePanel from '@/components/authz/AuthzRulePanel.vue'
import AuthzScopeTab from '@/components/authz/AuthzScopeTab.vue'
import AuthzDedupTab from '@/components/authz/AuthzDedupTab.vue'
import AuthzApiRulesTab from '@/components/authz/AuthzApiRulesTab.vue'
import AuthzReplayTab from '@/components/authz/AuthzReplayTab.vue'
import AuthzTestInfoTab from '@/components/authz/AuthzTestInfoTab.vue'
import AuthzReportTab from '@/components/authz/AuthzReportTab.vue'
import { authzStore } from '@/stores/authz'
import { authzExtStore } from '@/stores/authzExt'
import { authzViewStore } from '@/stores/authzView'

const { t } = useI18n()

const loading = authzStore.loading
const loaded = authzStore.loaded
const tab = authzViewStore.activeTab

const tabs = computed(() => [
  { name: 'test', label: t('authz.tabs.test') },
  { name: 'runConfig', label: t('authz.tabs.runConfig') },
  { name: 'rules', label: t('authz.tabs.rules') },
  { name: 'scope', label: t('authz.tabs.scope') },
  { name: 'dedup', label: t('authz.tabs.dedup') },
  { name: 'apiRules', label: t('authz.tabs.apiRules') },
  { name: 'replay', label: t('authz.tabs.replay') },
  { name: 'testInfo', label: t('authz.tabs.testInfo') },
  { name: 'report', label: t('authz.tabs.report') }
])

onMounted(() => {
  void authzStore.ensureLoaded()
  void authzExtStore.ensureLoaded()
})
</script>

<style scoped>
.authz-panel {
  @apply flex h-full min-h-0 w-full flex-col;
  background: rgb(var(--c-page));
}

.panel-loading {
  @apply flex flex-1 items-center justify-center gap-2 text-xs text-gray-400;
}

.authz-tabs {
  @apply h-full min-h-0 flex-1;
}

.authz-tabs :deep(.g-tabs__content) {
  overflow: hidden;
}
</style>
