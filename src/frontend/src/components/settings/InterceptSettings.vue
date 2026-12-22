<template>
  <div class="intercept-settings">
    <div class="page-toolbar">
      <ScopedScopeBar
        v-model:scope="scope"
        :project-override="projectOverride"
        :clearing="clearing"
        @clear="handleClearProject"
      />
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="saving" @click="resetEditor">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" @click="save">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <div v-if="!interceptEnabled && !loading" class="global-off">
      <DdWarning size="16" />
      {{ t('settings.interceptPage.globalOff') }}
    </div>

    <section class="card">
      <div class="startup-card">
        <div class="startup-heading">
          <h5>{{ t('settings.interceptPage.startupTitle') }}</h5>
          <p>{{ t('settings.interceptPage.startupHint') }}</p>
        </div>
        <label v-for="option in startupOptions" :key="option.value" class="startup-option">
          <input v-model="startup" type="radio" name="intercept-startup" :value="option.value" />
          <span>{{ t(option.labelKey) }}</span>
        </label>
      </div>

      <div v-if="loading" class="loading-hint">
        <GSpinner type="circle" size="20" />
      </div>
      <div v-else class="editor-wrap">
        <InterceptRulesEditor
          ref="editorRef"
          :config="config"
          :intercept-enabled="interceptEnabled"
          :show-global-off="false"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdWarning } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSpinner from 'dingdong-ui/components/feedback/GSpinner.vue'
import InterceptRulesEditor from '@/components/intercept/InterceptRulesEditor.vue'
import { toast } from '@/composables/useToast'
import { normalizeInterceptConfig } from '@/components/panels/composables/interceptConfigMapper'
import { defaultInterceptConfig, type InterceptConfig, type InterceptStartupMode } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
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
} = useScopedSettings('intercept')

const config = ref<InterceptConfig>(defaultInterceptConfig())
const startup = ref<InterceptStartupMode>('disable')
const interceptEnabled = ref(false)
const editorRef = ref<{ validate: () => string; reset: () => void; snapshot: () => InterceptConfig } | null>(null)

const startupOptions: Array<{ value: InterceptStartupMode; labelKey: string }> = [
  { value: 'enable', labelKey: 'settings.interceptPage.startupEnable' },
  { value: 'disable', labelKey: 'settings.interceptPage.startupDisable' },
  { value: 'restore', labelKey: 'settings.interceptPage.startupRestore' }
]

watch(
  levelConfig,
  (value) => {
    const normalized = normalizeInterceptConfig(value as Partial<InterceptConfig> | null)
    config.value = normalized
    startup.value = normalized.startup
  },
  { immediate: true }
)

onMounted(async () => {
  try {
    const status = await ipcApiService.getInterceptStatus()
    interceptEnabled.value = status.enabled
  } catch {
    interceptEnabled.value = false
  }
})

function resetEditor(): void {
  editorRef.value?.reset()
  startup.value = config.value.startup
}

async function save(): Promise<void> {
  const error = editorRef.value?.validate() ?? ''
  if (error) {
    toast.warning(error)
    return
  }
  const snapshot = editorRef.value?.snapshot()
  if (!snapshot) return
  snapshot.startup = startup.value
  if (await persistScoped(snapshot)) {
    config.value = normalizeInterceptConfig(snapshot)
    startup.value = snapshot.startup
  }
}

async function handleClearProject(): Promise<void> {
  await clearProject()
  resetEditor()
}
</script>

<style scoped>
.intercept-settings {
  @apply flex flex-col gap-3 h-full min-h-[520px];
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2 shrink-0;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.card {
  @apply flex flex-1 flex-col min-h-0 bg-white border border-gray-200 rounded-lg overflow-hidden;
}
.global-off {
  @apply flex items-center gap-2 px-4 py-2 text-xs text-amber-700 bg-amber-50
         border border-amber-200 rounded shrink-0;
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
.loading-hint {
  @apply flex-1 flex items-center justify-center;
}
.editor-wrap {
  @apply flex-1 min-h-0;
}
</style>