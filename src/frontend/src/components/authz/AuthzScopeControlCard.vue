<template>
  <section class="card">
    <h4 class="card-title">{{ t('authz.scope.controlTitle') }}</h4>
    <div class="control-row">
      <GSwitch
        :model-value="config.autoTestEnabled"
        size="small"
        @update:model-value="toggleAutoTest"
      >
        <span class="switch-label">{{ t('authz.scope.autoTest') }}</span>
      </GSwitch>
      <span class="hint">{{ t('authz.scope.autoTestHint') }}</span>
    </div>
    <div class="control-row">
      <GSwitch
        :model-value="config.useTargetScope"
        size="small"
        @update:model-value="toggleTargetScope"
      >
        <span class="switch-label">{{ t('authz.scope.useTargetScope') }}</span>
      </GSwitch>
    </div>
    <div class="control-row">
      <GButton variant="secondary" size="sm" @click="clearDedup">
        {{ t('authz.scope.clearDedup') }}
      </GButton>
      <span class="state-text">{{ statusText }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { useToast } from '@/composables/useToast'
import { authzStore } from '@/stores/authz'
import { authzExtStore } from '@/stores/authzExt'

const { t } = useI18n()
const { success } = useToast()

const config = authzStore.config
const autoState = authzExtStore.autoState

const statusText = computed(() => {
  const state = autoState.value
  return state.enabled
    ? `${t('authz.scope.statusRunning')} | ${t('authz.scope.processedCount', { count: state.processedCount })}`
    : t('authz.scope.statusStopped')
})

async function toggleAutoTest(value: boolean): Promise<void> {
  await authzStore.saveConfig({ ...authzStore.config.value, autoTestEnabled: value })
  await authzExtStore.loadAutoState()
}

async function toggleTargetScope(value: boolean): Promise<void> {
  await authzStore.saveConfig({ ...authzStore.config.value, useTargetScope: value })
}

async function clearDedup(): Promise<void> {
  await authzExtStore.clearDedupKeys()
  success(t('authz.scope.dedupCleared'))
}
</script>

<style scoped>
.card {
  @apply shrink-0 rounded-lg border border-gray-200 bg-white p-3;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.control-row {
  @apply mt-2 flex items-center gap-2;
}

.switch-label {
  @apply text-[11px] text-gray-700;
}

.hint {
  @apply text-[10px] text-gray-400;
}

.state-text {
  @apply text-[11px] text-gray-500;
}
</style>
