<template>
  <div class="intercept-settings">
    <section class="card">
      <header class="card-header">
        <h4 class="card-title">{{ t('settings.interceptPage.title') }}</h4>
        <p class="card-desc">{{ t('settings.interceptPage.desc') }}</p>
      </header>

      <div v-if="!interceptEnabled" class="global-off">
        <RiErrorWarningLine size="16" />
        {{ t('settings.interceptPage.globalOff') }}
      </div>

      <div class="startup-card">
        <div class="startup-heading">
          <h5>{{ t('settings.interceptPage.startupTitle') }}</h5>
          <p>{{ t('settings.interceptPage.startupHint') }}</p>
        </div>
        <label v-for="option in startupOptions" :key="option.value" class="startup-option">
          <input
            v-model="config.startup"
            type="radio"
            name="intercept-startup"
            :value="option.value"
          />
          <span>{{ t(option.labelKey) }}</span>
        </label>
      </div>

      <div class="editor-wrap">
        <InterceptRulesEditor
          ref="editorRef"
          :config="config"
          :intercept-enabled="interceptEnabled"
          :show-global-off="false"
        />
      </div>
    </section>

    <div class="actions">
      <span class="project-hint">{{ t('settings.interceptPage.projectHint') }}</span>
      <GButton variant="primary" :loading="saving" :disabled="loading" @click="save">
        {{ t('settings.interceptPage.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GButton from '@/components/ui/basic/GButton.vue'
import InterceptRulesEditor from '@/components/intercept/InterceptRulesEditor.vue'
import { toast } from '@/composables/useToast'
import type { InterceptConfig, InterceptStartupMode } from '@/services/api'
import { useInterceptSettings } from './intercept/useInterceptSettings'
import { RiErrorWarningLine } from '@remixicon/vue'

const { t } = useI18n()
const { config, interceptEnabled, loading, saving, save: persist } = useInterceptSettings()

const startupOptions: Array<{ value: InterceptStartupMode; labelKey: string }> = [
  { value: 'enable', labelKey: 'settings.interceptPage.startupEnable' },
  { value: 'disable', labelKey: 'settings.interceptPage.startupDisable' },
  { value: 'restore', labelKey: 'settings.interceptPage.startupRestore' }
]

interface RulesEditorExposed {
  validate: () => string
  snapshot: () => InterceptConfig
}

const editorRef = ref<RulesEditorExposed | null>(null)

const save = async () => {
  const error = editorRef.value?.validate() ?? ''
  if (error) {
    toast.warning(error)
    return
  }
  const snapshot = editorRef.value?.snapshot()
  if (snapshot) {
    snapshot.startup = config.value.startup
    await persist(snapshot)
  }
}
</script>

<style scoped>
.intercept-settings {
  @apply flex flex-col gap-3 h-full min-h-[520px];
}
.card {
  @apply flex flex-1 flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}
.card-header {
  @apply px-4 py-3 border-b border-gray-200 shrink-0;
}
.card-title {
  @apply text-sm font-semibold text-gray-800;
}
.card-desc {
  @apply text-xs text-gray-500 mt-1;
}
.global-off {
  @apply flex items-center gap-2 px-4 py-2 text-xs text-amber-700 bg-amber-50
         border-b border-amber-200 shrink-0;
}
.startup-card {
  @apply px-4 py-3 border-b border-gray-200 shrink-0;
}
.startup-heading h5 {
  @apply text-sm font-semibold text-gray-800;
}
.startup-heading p {
  @apply text-xs text-gray-500 mt-1;
}
.startup-option {
  @apply flex items-center gap-2 mt-2 text-sm text-gray-700 cursor-pointer;
}
.startup-option input {
  @apply accent-blue-600;
}
.editor-wrap {
  @apply flex-1 min-h-0;
}
.actions {
  @apply flex items-center justify-between gap-3 shrink-0;
}
.project-hint {
  @apply text-xs text-gray-400;
}
</style>
