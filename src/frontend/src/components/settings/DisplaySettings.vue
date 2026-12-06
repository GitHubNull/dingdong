<template>
  <div class="display-settings">
    <div class="page-toolbar">
      <span class="scope-note">{{ t('settings.displayPage.scopeNote') }}</span>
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
        <span class="field-label">{{ t('settings.ui.language') }}</span>
        <GSelect v-model="language" :options="languageOptions" />
        <span class="field-hint">{{ t('settings.ui.languageHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.showSessionEntry') }}</span>
          <GSwitch v-model="showSessionEntry" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.showSessionEntryHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.showAuthzEntry') }}</span>
          <GSwitch v-model="showAuthzEntry" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.showAuthzEntryHelp') }}</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from '@/components/ui/basic/GButton.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import type { UiLanguage } from '@/services/api'
import { useUiSettings } from './ui/useUiSettings'

const { t } = useI18n()
const { settings, loading, saving, save } = useUiSettings()

const language = ref<UiLanguage>('zh-CN')
const showSessionEntry = ref(true)
const showAuthzEntry = ref(false)

watch(
  settings,
  (value) => {
    language.value = value.language
    showSessionEntry.value = value.showSessionEntry
    showAuthzEntry.value = value.showAuthzEntry
  },
  { immediate: true }
)

const languageOptions = computed(() => [
  { value: 'zh-CN', label: t('settings.ui.zhCN') },
  { value: 'en-US', label: t('settings.ui.enUS') }
])

const dirty = computed(
  () =>
    language.value !== settings.value.language ||
    showSessionEntry.value !== settings.value.showSessionEntry ||
    showAuthzEntry.value !== settings.value.showAuthzEntry
)

function resetDraft(): void {
  language.value = settings.value.language
  showSessionEntry.value = settings.value.showSessionEntry
  showAuthzEntry.value = settings.value.showAuthzEntry
}

async function handleSave(): Promise<void> {
  await save({
    language: language.value,
    showSessionEntry: showSessionEntry.value,
    showAuthzEntry: showAuthzEntry.value
  })
}
</script>

<style scoped>
.display-settings {
  @apply flex flex-col gap-3;
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.scope-note {
  @apply text-xs text-gray-500;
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
.switch-row {
  @apply flex items-center justify-between gap-3;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
</style>