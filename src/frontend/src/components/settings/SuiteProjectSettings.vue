<template>
  <div class="suite-project-settings">
    <div class="page-toolbar">
      <span class="scope-note">{{ t('settings.suiteProjectPage.scopeNote') }}</span>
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
        <span class="field-label">{{ t('common.project.settingsDialog.tempDir') }}</span>
        <div class="path-row">
          <GInput v-model="tempDir" :placeholder="settings?.defaultTemporaryProjectDir ?? ''" />
          <GButton size="sm" variant="secondary" @click="chooseDirectory">
            {{ t('common.project.settingsDialog.chooseDir') }}
          </GButton>
          <GButton size="sm" variant="secondary" @click="resetDefaultDir">
            {{ t('common.project.settingsDialog.resetDefault') }}
          </GButton>
        </div>
        <span class="field-hint">{{ t('common.project.settingsDialog.tempDirHint') }}</span>
      </div>

      <div class="form-field">
        <span class="field-label">{{ t('common.project.settingsDialog.template') }}</span>
        <GInput v-model="template" />
        <span class="field-hint">{{ t('common.project.settingsDialog.templateHint') }}</span>
      </div>

      <div class="preview-row">
        <span class="field-label">{{ t('common.project.settingsDialog.preview') }}</span>
        <code class="preview-name">{{ preview || '-' }}</code>
      </div>
      <p v-if="previewError" class="page-error">{{ previewError }}</p>
      <p v-if="dirError" class="page-error">{{ dirError }}</p>

      <div class="form-field">
        <div class="field-row">
          <span class="field-label">{{ t('common.project.settingsDialog.recentLimit') }}</span>
          <GNumberInput
            v-model="recentLimit"
            class="limit-input"
            size="small"
            :min="RECENT_LIMIT_MIN"
            :max="RECENT_LIMIT_MAX"
            :precision="0"
            controls
          />
        </div>
        <span class="field-hint">{{ t('common.project.settingsDialog.recentLimitHint') }}</span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import {
  RECENT_LIMIT_MAX,
  RECENT_LIMIT_MIN,
  useProjectPreferences
} from '@/components/panels/project/useProjectPreferences'
import { toast } from '@/composables/useToast'
import { projectStore } from '@/stores/project'

const { t } = useI18n()
const {
  tempDir,
  template,
  recentLimit,
  preview,
  previewError,
  dirError,
  applySettings,
  chooseDirectory,
  resetDefaultDir,
  buildInput,
  deactivate
} = useProjectPreferences()

const loading = ref(true)
const saving = ref(false)
const settings = projectStore.settings

const draftKey = computed(() =>
  JSON.stringify({
    tempDir: tempDir.value.trim(),
    template: template.value.trim(),
    limit: Math.round(recentLimit.value ?? 9)
  })
)
const savedKey = computed(() => {
  const value = settings.value
  return JSON.stringify({
    tempDir: value?.temporaryProjectDir ?? '',
    template: value?.temporaryProjectNameTemplate ?? '',
    limit: value?.recentProjectsDisplayLimit ?? 9
  })
})
const dirty = computed(() => draftKey.value !== savedKey.value)

onMounted(async () => {
  try {
    await projectStore.init()
    applySettings(settings.value)
  } catch {
    applySettings(null)
  } finally {
    loading.value = false
  }
})

watch(settings, (value) => {
  if (!loading.value && !dirty.value) applySettings(value)
})

function resetDraft(): void {
  applySettings(settings.value)
}

async function handleSave(): Promise<void> {
  if (previewError.value) return
  saving.value = true
  try {
    const saved = await projectStore.saveSettings(buildInput())
    applySettings(saved)
    toast.success(t('settings.page.saved'))
  } catch (cause) {
    toast.error(
      t('settings.page.saveFailed', {
        message: cause instanceof Error ? cause.message : String(cause)
      })
    )
  } finally {
    saving.value = false
  }
}

// 页面卸载时不保留模板变化的自动预览计时器。
onUnmounted(() => deactivate())
</script>

<style scoped>
.suite-project-settings {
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
.field-row {
  @apply flex items-center justify-between gap-2;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.path-row {
  @apply flex flex-wrap items-center gap-2;
}
.preview-row {
  @apply flex items-center justify-between gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2;
}
.preview-name {
  @apply text-xs text-gray-700;
}
.limit-input {
  @apply w-24;
}
.page-error {
  @apply rounded border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700;
}
</style>