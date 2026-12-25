<template>
  <div class="mock-settings">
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

    <p v-if="loading" class="page-loading">{{ t('settings.page.loading') }}</p>

    <section v-else class="card">
      <div class="form-field">
        <div class="field-row">
          <span class="field-label">{{ t('settings.mockPage.enabled') }}</span>
          <GSwitch v-model="enabled" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.mockPage.enabledHint') }}</span>
      </div>

      <div class="form-field">
        <div class="field-row">
          <span class="field-label">{{ t('settings.mockPage.scriptTimeout') }}</span>
          <GNumberInput v-model="timeoutSeconds" size="small" :min="1" :max="120" />
        </div>
        <span class="field-hint">{{ t('settings.mockPage.scriptTimeoutHint') }}</span>
      </div>

      <div class="form-field">
        <div class="field-row">
          <span class="field-label">{{ t('settings.mockPage.maxRules') }}</span>
          <GNumberInput v-model="maxRules" size="small" :min="minMaxRules" :max="5000" />
        </div>
        <span class="field-hint">{{ t('settings.mockPage.maxRulesHint') }}</span>
      </div>

      <div class="summary-row">
        <span>{{ t('settings.mockPage.ruleCount', { count: base.rules.length }) }}</span>
        <span class="field-hint">{{ t('settings.mockPage.rulesHint') }}</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { defaultMockConfig, normalizeMockConfig, type MockConfig } from '@/services/api'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import { useScopedSettings } from '@/components/modules/composables/useScopedSettings'

const { t } = useI18n()
const {
  scope,
  loading,
  saving,
  clearing,
  projectOverride,
  levelConfig,
  save: persistScoped,
  clearProject
} = useScopedSettings('mock')

const base = ref<MockConfig>(defaultMockConfig())
const enabled = ref(false)
const timeoutSeconds = ref(30)
const maxRules = ref(1000)

const minMaxRules = computed(() => Math.max(1, base.value.rules.length))

const dirty = computed(
  () =>
    enabled.value !== base.value.enabled ||
    Math.round(timeoutSeconds.value || 0) !== Math.round(base.value.scriptTimeoutMs / 1000) ||
    Math.round(maxRules.value || 0) !== base.value.maxRules
)

watch(
  levelConfig,
  (value) => {
    base.value = normalizeMockConfig(value)
    resetDraft()
  },
  { immediate: true }
)

function resetDraft(): void {
  enabled.value = base.value.enabled
  timeoutSeconds.value = Math.max(1, Math.round(base.value.scriptTimeoutMs / 1000))
  maxRules.value = base.value.maxRules
}

async function handleSave(): Promise<void> {
  const seconds = Math.max(1, Math.min(120, Math.trunc(Number(timeoutSeconds.value) || 30)))
  const limit = Math.max(
    base.value.rules.length,
    Math.min(5000, Math.trunc(Number(maxRules.value) || 1000))
  )
  const next: MockConfig = {
    ...base.value,
    enabled: enabled.value,
    scriptTimeoutMs: seconds * 1000,
    maxRules: limit
  }
  if (await persistScoped(next)) {
    base.value = next
    resetDraft()
  }
}

async function handleClearProject(): Promise<void> {
  await clearProject()
  resetDraft()
}
</script>

<style scoped>
.mock-settings {
  @apply flex flex-col gap-3;
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.page-loading {
  @apply text-xs text-gray-500;
}
.card {
  @apply flex flex-col gap-4 rounded-lg border border-gray-200 bg-white px-4 py-4;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.field-row {
  @apply flex items-center justify-between gap-3;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.summary-row {
  @apply flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-xs text-gray-600;
}
</style>