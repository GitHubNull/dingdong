<template>
  <div class="settings-page">
    <div class="page-toolbar">
      <ScopedScopeBar
        v-model:scope="scope"
        :project-override="projectOverride"
        :clearing="clearing"
        @clear="handleClearProject"
      />
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="!dirty || saving" @click="resetDraft">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" :disabled="!dirty" @click="handleSave">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <p v-if="errorText" class="page-error" role="alert">{{ errorText }}</p>
    <p v-else-if="loading" class="page-loading">{{ t('settings.page.loading') }}</p>

    <div v-else class="page-body">
      <ScopeRulesEditor v-model="draft" :busy="saving" @notice="errorText = ''" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import ScopeRulesEditor from '@/components/target/ScopeRulesEditor.vue'
import {
  cloneScopeConfig,
  createEmptyScopeConfig,
  validateScopeConfig
} from '@/components/target/scopeRules'
import type { ScopeConfig } from '@/services/api'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import { useScopedSettings } from '@/components/modules/composables/useScopedSettings'

const { t } = useI18n()

const { scope, loading, saving, clearing, projectOverride, levelConfig, save, clearProject } =
  useScopedSettings('scope')

const draft = ref<ScopeConfig>(createEmptyScopeConfig())
const errorText = ref('')

const dirty = computed(
  () => JSON.stringify(draft.value) !== JSON.stringify(levelConfig.value ?? null)
)

watch(
  levelConfig,
  (value) => {
    draft.value = value
      ? cloneScopeConfig(value as ScopeConfig)
      : createEmptyScopeConfig()
    errorText.value = ''
  },
  { immediate: true }
)

function resetDraft(): void {
  draft.value = levelConfig.value
    ? cloneScopeConfig(levelConfig.value as ScopeConfig)
    : createEmptyScopeConfig()
  errorText.value = ''
}

async function handleSave(): Promise<void> {
  errorText.value = validateScopeConfig(draft.value) ?? ''
  if (errorText.value) return
  await save(cloneScopeConfig(draft.value))
}

async function handleClearProject(): Promise<void> {
  await clearProject()
  resetDraft()
}
</script>

<style scoped>
.settings-page {
  @apply flex flex-col gap-3;
}

.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}

.toolbar-actions {
  @apply flex items-center gap-2;
}

.page-error {
  @apply rounded border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700;
}

.page-loading {
  @apply text-xs text-gray-500;
}

.page-body {
  @apply flex min-h-0 flex-col;
}
</style>