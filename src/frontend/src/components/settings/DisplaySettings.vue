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
        <span class="field-label">{{ t('settings.ui.theme') }}</span>
        <GSelect v-model="themeDraft" :options="themeOptions" />
        <span class="field-hint">{{ t('settings.ui.themeHelp') }}</span>
      </div>
      <div class="form-field">
        <span class="field-label">{{ t('settings.ui.toolbarAlignment') }}</span>
        <GSelect v-model="alignmentDraft" :options="alignmentOptions" />
        <span class="field-hint">{{ t('settings.ui.toolbarAlignmentHelp') }}</span>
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
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.showPipelineEntry') }}</span>
          <GSwitch v-model="showPipelineEntry" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.showPipelineEntryHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.syntaxHighlight') }}</span>
          <GSwitch v-model="syntaxHighlight" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.syntaxHighlightHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.methodHighlight') }}</span>
          <GSwitch v-model="methodHighlight" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.methodHighlightHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.statusCodeHighlight') }}</span>
          <GSwitch v-model="statusCodeHighlight" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.statusCodeHighlightHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.startupSound') }}</span>
          <GSwitch v-model="startupSoundEnabled" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.startupSoundHelp') }}</span>
      </div>
      <div class="form-field">
        <span class="field-label">{{ t('settings.ui.startupSoundPreset') }}</span>
        <div class="sound-row">
          <GSelect
            v-model="startupSoundPreset"
            :options="startupSoundOptions"
            :disabled="!startupSoundEnabled"
          />
          <GButton
            size="sm"
            variant="toolbar"
            :loading="previewing"
            @click="previewStartupSound"
          >
            {{ t('settings.ui.previewStartupSound') }}
          </GButton>
        </div>
        <span class="field-hint">{{ t('settings.ui.startupSoundPresetHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.trafficMonitor') }}</span>
          <GSwitch v-model="trafficMonitorEnabled" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.trafficMonitorHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="field-row">
          <span class="field-label">{{ t('settings.ui.trafficMonitorInterval') }}</span>
          <GNumberInput
            v-model="trafficMonitorIntervalSeconds"
            class="w-36 shrink-0"
            size="small"
            :min="1.5"
            :max="15"
            :step="0.5"
            :precision="1"
            step-only
            :disabled="!trafficMonitorEnabled"
          >
            <template #suffix>{{ t('settings.ui.trafficMonitorIntervalUnit') }}</template>
          </GNumberInput>
        </div>
        <span class="field-hint">{{ t('settings.ui.trafficMonitorIntervalHelp') }}</span>
      </div>
      <div class="form-field">
        <div class="switch-row">
          <span class="field-label">{{ t('settings.ui.nativeContextMenu') }}</span>
          <GSwitch v-model="nativeContextMenu" size="small" />
        </div>
        <span class="field-hint">{{ t('settings.ui.nativeContextMenuHelp') }}</span>
      </div>
    </section>

    <!-- 手动流水线：与流水线模块「手动执行」分组共享同一份 pipeline.yaml 配置 -->
    <section v-if="!loading" class="card">
      <header class="card-title">{{ t('settings.ui.manualPipeline') }}</header>
      <div class="form-field">
        <span class="field-label">{{ t('settings.ui.manualActivation') }}</span>
        <GSelect v-model="manualMode" :options="manualActivationOptions" />
        <span class="field-hint">{{ t('settings.ui.manualActivationHelp') }}</span>
        <span v-if="manualActivationProjectOverride" class="field-hint field-hint--warn">
          {{ t('settings.ui.manualActivationProjectOverride') }}
        </span>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import { toast } from '@/composables/useToast'
import type { StartupSoundPreset, ThemeMode, ToolbarAlignment, UiLanguage } from '@/services/api'
import type { ManualActivationMode } from '@/services/api/pipelineTypes'
import { startupSoundStore } from '@/stores/startupSound'
import { theme } from '@/stores/theme'
import { toolbarAlignment } from '@/stores/toolbarAlignment'
import {
  normalizeTrafficMonitorInterval,
  trafficMonitorEnabled as runtimeTrafficMonitorEnabled
} from '@/stores/trafficMonitor'
import { useManualActivationSettings } from './ui/useManualActivationSettings'
import { useUiSettings } from './ui/useUiSettings'

const { t } = useI18n()
const { settings, loading, saving, save } = useUiSettings()
const manualActivation = useManualActivationSettings()
const manualActivationProjectOverride = manualActivation.projectOverride

const language = ref<UiLanguage>('zh-CN')
const themeDraft = ref<ThemeMode>('light')
const alignmentDraft = ref<ToolbarAlignment>('center')
const showSessionEntry = ref(true)
const showAuthzEntry = ref(false)
const showPipelineEntry = ref(false)
const syntaxHighlight = ref(true)
const methodHighlight = ref(true)
const statusCodeHighlight = ref(true)
const startupSoundEnabled = ref(true)
const startupSoundPreset = ref<StartupSoundPreset>('moyeBell')
const trafficMonitorEnabled = ref(true)
const trafficMonitorIntervalSeconds = ref(5)
const nativeContextMenu = ref(false)
const previewing = ref(false)
const manualMode = ref<ManualActivationMode>('multi')
const savedManualMode = ref<ManualActivationMode>('multi')

onMounted(() => {
  void manualActivation.load()
})

watch(
  () => manualActivation.loaded.value,
  (ready) => {
    if (!ready) return
    manualMode.value = manualActivation.mode.value
    savedManualMode.value = manualActivation.mode.value
  },
  { immediate: true }
)

watch(
  settings,
  (value) => {
    language.value = value.language
    themeDraft.value = value.theme
    alignmentDraft.value = value.toolbarAlignment
    showSessionEntry.value = value.showSessionEntry
    showAuthzEntry.value = value.showAuthzEntry
    showPipelineEntry.value = value.showPipelineEntry
    syntaxHighlight.value = value.syntaxHighlight
    methodHighlight.value = value.methodHighlight
    statusCodeHighlight.value = value.statusCodeHighlight
    startupSoundEnabled.value = value.startupSound.enabled
    startupSoundPreset.value = value.startupSound.preset
    trafficMonitorEnabled.value = value.trafficMonitor?.enabled !== false
    trafficMonitorIntervalSeconds.value = normalizeTrafficMonitorInterval(value.trafficMonitor?.intervalMs) / 1000
    nativeContextMenu.value = value.nativeContextMenu === true
  },
  { immediate: true }
)

// 顶栏主题切换/底栏拖拽与设置页是同一值的不同入口：外部改动即时同步草稿
watch(theme, (value) => {
  themeDraft.value = value
})
watch(toolbarAlignment, (value) => {
  alignmentDraft.value = value
})
watch(runtimeTrafficMonitorEnabled, (value) => {
  trafficMonitorEnabled.value = value
})

const languageOptions = computed(() => [
  { value: 'zh-CN', label: t('settings.ui.zhCN') },
  { value: 'en-US', label: t('settings.ui.enUS') }
])

const themeOptions = computed(() => [
  { value: 'light', label: t('settings.ui.themeLight') },
  { value: 'dark', label: t('settings.ui.themeDark') }
])

const alignmentOptions = computed(() => [
  { value: 'left', label: t('settings.ui.toolbarAlignLeft') },
  { value: 'center', label: t('settings.ui.toolbarAlignCenter') },
  { value: 'right', label: t('settings.ui.toolbarAlignRight') }
])

const startupSoundOptions = computed(() => [
  { value: 'moyeBell', label: t('settings.ui.startupSoundMoyeBell') },
  { value: 'clearDingdong', label: t('settings.ui.startupSoundClearDingdong') },
  { value: 'nightChime', label: t('settings.ui.startupSoundNightChime') }
])

const manualActivationOptions = computed(() => [
  { value: 'exclusive', label: t('pipeline.manual.mode.exclusive') },
  { value: 'multi', label: t('pipeline.manual.mode.multi') }
])

const dirty = computed(
  () =>
    language.value !== settings.value.language ||
    themeDraft.value !== settings.value.theme ||
    alignmentDraft.value !== settings.value.toolbarAlignment ||
    showSessionEntry.value !== settings.value.showSessionEntry ||
    showAuthzEntry.value !== settings.value.showAuthzEntry ||
    showPipelineEntry.value !== settings.value.showPipelineEntry ||
    syntaxHighlight.value !== settings.value.syntaxHighlight ||
    methodHighlight.value !== settings.value.methodHighlight ||
    statusCodeHighlight.value !== settings.value.statusCodeHighlight ||
    startupSoundEnabled.value !== settings.value.startupSound.enabled ||
    startupSoundPreset.value !== settings.value.startupSound.preset ||
    trafficMonitorEnabled.value !== (settings.value.trafficMonitor?.enabled !== false) ||
    normalizeTrafficMonitorInterval(trafficMonitorIntervalSeconds.value * 1000) !==
      normalizeTrafficMonitorInterval(settings.value.trafficMonitor?.intervalMs) ||
    nativeContextMenu.value !== (settings.value.nativeContextMenu === true) ||
    manualMode.value !== savedManualMode.value
)

function resetDraft(): void {
  language.value = settings.value.language
  themeDraft.value = settings.value.theme
  alignmentDraft.value = settings.value.toolbarAlignment
  showSessionEntry.value = settings.value.showSessionEntry
  showAuthzEntry.value = settings.value.showAuthzEntry
  showPipelineEntry.value = settings.value.showPipelineEntry
  syntaxHighlight.value = settings.value.syntaxHighlight
  methodHighlight.value = settings.value.methodHighlight
  statusCodeHighlight.value = settings.value.statusCodeHighlight
  startupSoundEnabled.value = settings.value.startupSound.enabled
  startupSoundPreset.value = settings.value.startupSound.preset
  trafficMonitorEnabled.value = settings.value.trafficMonitor?.enabled !== false
  trafficMonitorIntervalSeconds.value = normalizeTrafficMonitorInterval(settings.value.trafficMonitor?.intervalMs) / 1000
  nativeContextMenu.value = settings.value.nativeContextMenu === true
  manualMode.value = savedManualMode.value
}

async function handleSave(): Promise<void> {
  const uiSaved = await save({
    language: language.value,
    theme: themeDraft.value,
    toolbarAlignment: alignmentDraft.value,
    showSessionEntry: showSessionEntry.value,
    showAuthzEntry: showAuthzEntry.value,
    showPipelineEntry: showPipelineEntry.value,
    syntaxHighlight: syntaxHighlight.value,
    methodHighlight: methodHighlight.value,
    statusCodeHighlight: statusCodeHighlight.value,
    startupSound: {
      enabled: startupSoundEnabled.value,
      preset: startupSoundPreset.value
    },
    trafficMonitor: {
      enabled: trafficMonitorEnabled.value,
      intervalMs: normalizeTrafficMonitorInterval(trafficMonitorIntervalSeconds.value * 1000)
    },
    nativeContextMenu: nativeContextMenu.value
  })
  // 手动激活模式与界面设置同页保存、写同一份 pipeline.yaml；失败只提示，保持草稿可重试
  if (!uiSaved || manualMode.value === savedManualMode.value) return
  try {
    const disabled = await manualActivation.save(manualMode.value)
    savedManualMode.value = manualMode.value
    if (disabled > 0) {
      toast.info(t('pipeline.manual.mode.disabledToast', { count: disabled }))
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    toast.error(t('settings.page.saveFailed', { message }))
  }
}

async function previewStartupSound(): Promise<void> {
  previewing.value = true
  try {
    await startupSoundStore.preview(startupSoundPreset.value)
  } catch (error) {
    console.warn('Failed to preview startup sound:', error)
    toast.error(t('settings.ui.previewStartupSoundFailed'))
  } finally {
    previewing.value = false
  }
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
.card-title {
  @apply text-sm font-semibold text-gray-800;
}
.form-field {
  @apply flex flex-col gap-1.5;
}
.switch-row {
  @apply flex items-center justify-between gap-3;
}
.field-row {
  @apply flex items-center justify-between gap-3;
}
.sound-row {
  @apply grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.field-hint--warn {
  @apply text-amber-700;
}
</style>