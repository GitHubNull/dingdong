<script lang="ts">
export const DEFAULT_FILTER_SCRIPT = `func matches(item *HistoryItem) bool {
    return item.Method == "GET"
}`
</script>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilterScript } from '@/services/api'
import type { ScriptFilterConfig } from '@/composables/requestFilterTypes'
import { ipcApiService } from '@/services/api'
import { codeFontSettings } from '@/stores/codeFont'
import { useFilterScriptLibrary } from './useFilterScriptLibrary'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import FilterScriptLibrary from './FilterScriptLibrary.vue'
import { DdFolderOpen, DdPlus, DdSave } from '@/components/ui/icon/ddCompatIcons'
const { t } = useI18n()

const props = defineProps<{ modelValue: ScriptFilterConfig }>()
const emit = defineEmits<{ 'update:modelValue': [value: ScriptFilterConfig] }>()

const initialSource = props.modelValue.source || DEFAULT_FILTER_SCRIPT
const initialName = props.modelValue.source ? t('filter.script.currentScript') : t('filter.script.newScript')
const scriptId = ref('')
const name = ref(initialName)
const source = ref(initialSource)
const savedName = ref(initialName)
const savedSource = ref(initialSource)
const enabled = ref(props.modelValue.enabled)
const { scripts, busy, refreshLibrary: refresh, saveScript, setScriptEnabled,
  deleteScript, prepareLibraryForApply } = useFilterScriptLibrary()
const errorText = ref('')
const notice = ref('')
// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)
const confirmOpen = ref(false)
const pendingAction = ref<'new' | 'enable' | 'delete'>('new')
const pendingScript = ref<FilterScript | null>(null)
const dirty = computed(() => name.value !== savedName.value || source.value !== savedSource.value)
const confirmContent = computed(() => {
  if (pendingAction.value === 'new') return t('filter.script.confirmNew')
  if (pendingAction.value === 'enable') return t('filter.script.confirmEnable')
  return t('filter.script.confirmDelete', { name: pendingScript.value?.name || '' })
})

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
function clearMessages() {
  errorText.value = ''
  notice.value = ''
}
async function refreshLibrary() {
  if (busy.value) return
  clearMessages()
  try {
    await refresh()
    const active = scripts.value.find(item => item.enabled)
    if (!props.modelValue.source && active) loadFromLibrary(active)
  } catch (error) {
    errorText.value = t('filter.script.loadFailed', { message: messageOf(error) })
  }
}
function resetNew() {
  clearMessages()
  scriptId.value = ''
  name.value = t('filter.script.newScript')
  source.value = DEFAULT_FILTER_SCRIPT
  savedName.value = name.value
  savedSource.value = source.value
  enabled.value = false
}
function requestNew() {
  if (dirty.value) {
    pendingAction.value = 'new'
    confirmOpen.value = true
  } else resetNew()
}
function loadFromLibrary(script: FilterScript) {
  clearMessages()
  scriptId.value = script.id
  name.value = script.name
  source.value = script.source
  savedName.value = script.name
  savedSource.value = script.source
  enabled.value = script.enabled
  notice.value = t('filter.script.loadedNotice', { name: script.name })
}
function requestToggleEnabled(script: FilterScript) {
  if (!script.enabled && dirty.value) {
    pendingAction.value = 'enable'
    pendingScript.value = script
    confirmOpen.value = true
    return
  }
  void toggleEnabled(script)
}
async function toggleEnabled(script: FilterScript) {
  clearMessages()
  try {
    const nextEnabled = !script.enabled
    await setScriptEnabled(script.id, nextEnabled)
    if (nextEnabled) {
      loadFromLibrary({ ...script, enabled: true })
      notice.value = t('filter.script.enabledNotice', { name: script.name })
    } else {
      enabled.value = false
      notice.value = t('filter.script.disabledNotice')
    }
  } catch (error) {
    errorText.value = t('filter.script.updateEnabledFailed', { message: messageOf(error) })
  }
}
async function prepareForApply() {
  clearMessages()
  await prepareLibraryForApply(scriptId.value, dirty.value, enabled.value)
}
async function loadFile() {
  clearMessages()
  busy.value = true
  try {
    const path = await ipcApiService.openFileDialog([
      { name: t('filter.script.goFile'), extensions: ['go'] },
      { name: t('filter.script.allFiles'), extensions: ['*'] }
    ])
    if (!path) return
    if (!path.toLowerCase().endsWith('.go')) throw new Error(t('filter.script.requireGo'))
    const script = await ipcApiService.loadFilterScriptFile(path)
    scriptId.value = ''
    name.value = script.name
    source.value = script.source
    savedName.value = ''
    savedSource.value = ''
    enabled.value = true
    notice.value = t('filter.script.fileLoaded')
  } catch (error) {
    errorText.value = t('filter.script.loadFileFailed', { message: messageOf(error) })
  } finally {
    busy.value = false
  }
}
async function saveToLibrary() {
  clearMessages()
  if (!name.value.trim()) { errorText.value = t('filter.script.nameRequired'); return }
  if (!source.value.trim()) { errorText.value = t('filter.script.sourceRequired'); return }
  try {
    const saved = await saveScript({
      id: scriptId.value, name: name.value, source: source.value, updatedAt: '', enabled: false
    })
    await setScriptEnabled(saved.id, enabled.value)
    scriptId.value = saved.id
    name.value = saved.name
    source.value = saved.source
    savedName.value = saved.name
    savedSource.value = saved.source
    notice.value = t('filter.script.savedNotice')
  } catch (error) {
    errorText.value = t('filter.script.saveFailed', { message: messageOf(error) })
  }
}
function requestDelete(script: FilterScript) {
  pendingAction.value = 'delete'
  pendingScript.value = script
  confirmOpen.value = true
}
async function confirmPendingAction() {
  if (pendingAction.value === 'new') { resetNew(); return }
  const script = pendingScript.value
  if (!script) return
  if (pendingAction.value === 'enable') { await toggleEnabled(script); return }
  clearMessages()
  try {
    await deleteScript(script.id)
    if (scriptId.value === script.id) resetNew()
    notice.value = t('filter.script.deletedNotice')
  } catch (error) {
    errorText.value = t('filter.script.deleteFailed', { message: messageOf(error) })
  }
}
watch(() => props.modelValue.source, value => {
  if (value === source.value) return
  scriptId.value = ''
  name.value = value ? t('filter.script.currentScript') : t('filter.script.newScript')
  source.value = value || DEFAULT_FILTER_SCRIPT
  savedName.value = name.value
  savedSource.value = source.value
})
watch(() => props.modelValue.enabled, value => {
  enabled.value = value
})
watch([source, enabled], ([nextSource, nextEnabled]) => {
  if (nextSource === props.modelValue.source && nextEnabled === props.modelValue.enabled) return
  emit('update:modelValue', { enabled: nextEnabled, source: nextSource })
})
onMounted(refreshLibrary)
defineExpose({ prepareForApply })
</script>

<template>
  <div class="script-editor-layout">
    <FilterScriptLibrary :scripts="scripts" :selected-id="scriptId" :loading="busy"
      @load="loadFromLibrary" @toggle-enabled="requestToggleEnabled" @delete="requestDelete" @refresh="refreshLibrary" />
    <section class="editor-panel" :aria-label="t('filter.script.editorAria')">
      <details class="trust-warning">
        <summary>{{ t('filter.script.trustSummary') }}</summary>
        <p>{{ t('filter.script.trustDetail') }}</p>
      </details>
      <div class="editor-toolbar">
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="requestNew">
          <template #icon><DdPlus size="14" /></template>{{ t('filter.script.new') }}
        </GButton>
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="loadFile">
          <template #icon><DdFolderOpen size="14" /></template>{{ t('filter.script.openGo') }}
        </GButton>
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="saveToLibrary">
          <template #icon><DdSave size="14" /></template>{{ t('filter.script.saveToLibrary') }}
        </GButton>
        <span v-if="dirty" class="unsaved-badge">{{ t('filter.script.unsaved') }}</span>
      </div>
      <GInput v-model="name" size="sm" :label="t('filter.script.nameLabel')" :placeholder="t('filter.script.namePlaceholder')" :disabled="busy" />
      <div class="source-label"><span>{{ t('filter.script.sourceLabel') }}</span><small>{{ t('filter.script.sourceHint') }}</small></div>
      <GCodeEditor
        v-model="source"
        language="go"
        :tab-size="4"
        :font-family="codeFontSettings.family"
        :font-size="codeFontSettings.size"
        :line-height="editorLineHeight"
        :show-minimap="false"
        fill
        min-height="0"
        :auto-resize="false"
        :disabled="busy"
        class="source-editor"
      />
      <div class="apply-row">
        <GCheckbox v-model="enabled" :label="t('filter.script.enableCurrent')" />
        <span class="apply-hint">{{ t('filter.script.applyHint') }}</span>
      </div>
      <p v-if="errorText" class="editor-error" role="alert">{{ errorText }}</p>
      <p v-else-if="notice" class="editor-notice" role="status">{{ notice }}</p>
    </section>
    <GConfirm v-model="confirmOpen" :title="pendingAction === 'delete' ? t('filter.script.confirmDeleteTitle') : t('filter.script.confirmDiscardTitle')"
      :content="confirmContent" :confirm-button-type="pendingAction === 'delete' ? 'danger' : 'primary'"
      :confirm-text="t('filter.script.confirm')" @confirm="confirmPendingAction" />
  </div>
</template>

<style scoped>
.script-editor-layout { @apply grid h-full min-h-0 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-[16rem_minmax(0,1fr)]; }
.editor-panel { @apply flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-hidden; }
.editor-toolbar { @apply flex flex-wrap items-center gap-2; }
.trust-warning { @apply shrink-0 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-800; }
.trust-warning summary { @apply cursor-pointer select-none px-2 py-1 font-medium; }
.trust-warning p { @apply px-2 pb-2 leading-5; }
.unsaved-badge { @apply rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700; }
.source-label { @apply flex shrink-0 items-center justify-between gap-3 text-sm font-medium text-gray-700; }
.source-label small { @apply font-mono text-[10px] font-normal text-gray-400; }
.source-editor { @apply min-h-0 flex-1; }
.apply-row { @apply flex shrink-0 flex-wrap items-center justify-between gap-3; }
.apply-hint { @apply text-xs text-gray-400; }
.editor-error { @apply max-h-20 shrink-0 overflow-y-auto rounded bg-red-50 p-2 text-xs leading-5 text-red-600; }
.editor-notice { @apply shrink-0 rounded bg-green-50 p-2 text-xs leading-5 text-green-700; }
</style>
