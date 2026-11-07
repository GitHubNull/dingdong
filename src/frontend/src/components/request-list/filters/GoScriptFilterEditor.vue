<script lang="ts">
export const DEFAULT_FILTER_SCRIPT = `func matches(item *HistoryItem) bool {
    return item.Method == "GET"
}`
</script>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { FilterScript } from '@/services/api'
import type { ScriptFilterConfig } from '@/composables/requestFilterTypes'
import { ipcApiService } from '@/services/api'
import { useFilterScriptLibrary } from './useFilterScriptLibrary'
import GButton from '@/components/ui/basic/GButton.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GoCodeEditor from './GoCodeEditor.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import FilterScriptLibrary from './FilterScriptLibrary.vue'
import { RiAddLine, RiFolderOpenLine, RiSaveLine } from '@remixicon/vue'

const props = defineProps<{ modelValue: ScriptFilterConfig }>()
const emit = defineEmits<{ 'update:modelValue': [value: ScriptFilterConfig] }>()

const initialSource = props.modelValue.source || DEFAULT_FILTER_SCRIPT
const initialName = props.modelValue.source ? '当前过滤脚本' : '新建过滤脚本'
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
const confirmOpen = ref(false)
const pendingAction = ref<'new' | 'enable' | 'delete'>('new')
const pendingScript = ref<FilterScript | null>(null)
const dirty = computed(() => name.value !== savedName.value || source.value !== savedSource.value)
const confirmContent = computed(() => {
  if (pendingAction.value === 'new') return '当前脚本有未保存修改，新建后将丢弃这些修改。是否继续？'
  if (pendingAction.value === 'enable') return '启用脚本库条目将载入其已保存源码，并丢弃当前未保存修改。是否继续？'
  return `确定从脚本库删除“${pendingScript.value?.name || ''}”吗？此操作不可撤销。`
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
    errorText.value = `读取脚本库失败：${messageOf(error)}`
  }
}
function resetNew() {
  clearMessages()
  scriptId.value = ''
  name.value = '新建过滤脚本'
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
  notice.value = `已载入“${script.name}”，点击弹窗底部“应用”后使用。`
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
      notice.value = `已启用“${script.name}”，点击弹窗底部“应用”后过滤。`
    } else {
      enabled.value = false
      notice.value = '已停用脚本库选择；应用后不过滤 Go 脚本。'
    }
  } catch (error) {
    errorText.value = `更新脚本启用状态失败：${messageOf(error)}`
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
      { name: 'Go 源文件', extensions: ['go'] },
      { name: '所有文件', extensions: ['*'] }
    ])
    if (!path) return
    if (!path.toLowerCase().endsWith('.go')) throw new Error('请选择 .go 格式的 Go 源码文件')
    const script = await ipcApiService.loadFilterScriptFile(path)
    scriptId.value = ''
    name.value = script.name
    source.value = script.source
    savedName.value = ''
    savedSource.value = ''
    enabled.value = true
    notice.value = '文件已载入编辑器；如需复用，请保存到脚本库。'
  } catch (error) {
    errorText.value = `载入 Go 文件失败：${messageOf(error)}`
  } finally {
    busy.value = false
  }
}
async function saveToLibrary() {
  clearMessages()
  if (!name.value.trim()) { errorText.value = '请输入脚本名称'; return }
  if (!source.value.trim()) { errorText.value = '脚本源码不能为空'; return }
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
    notice.value = '已保存到脚本库。'
  } catch (error) {
    errorText.value = `保存脚本失败：${messageOf(error)}`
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
    notice.value = '脚本已从脚本库删除。'
  } catch (error) {
    errorText.value = `删除脚本失败：${messageOf(error)}`
  }
}
watch(() => props.modelValue.source, value => {
  if (value === source.value) return
  scriptId.value = ''
  name.value = value ? '当前过滤脚本' : '新建过滤脚本'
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
    <section class="editor-panel" aria-label="Go 脚本编辑器">
      <details class="trust-warning">
        <summary>受信任脚本，非沙箱</summary>
        <p>Go 脚本由本机 Go 工具链编译并以当前用户权限运行。仅载入和运行你信任的源码，脚本可能访问本机资源。</p>
      </details>
      <div class="editor-toolbar">
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="requestNew">
          <template #icon><RiAddLine size="14" /></template>新建
        </GButton>
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="loadFile">
          <template #icon><RiFolderOpenLine size="14" /></template>打开 .go
        </GButton>
        <GButton variant="toolbar" size="sm" :disabled="busy" @click="saveToLibrary">
          <template #icon><RiSaveLine size="14" /></template>保存到脚本库
        </GButton>
        <span v-if="dirty" class="unsaved-badge">未保存</span>
      </div>
      <GInput v-model="name" size="sm" label="脚本名称" placeholder="例如：仅显示 JSON API" :disabled="busy" />
      <div class="source-label"><span>Go 源码</span><small>实现 func matches(item *HistoryItem) bool</small></div>
      <GoCodeEditor v-model="source" class="source-editor" :disabled="busy" />
      <div class="apply-row">
        <GCheckbox v-model="enabled" label="启用当前脚本" />
        <span class="apply-hint">底部“应用”后生效</span>
      </div>
      <p v-if="errorText" class="editor-error" role="alert">{{ errorText }}</p>
      <p v-else-if="notice" class="editor-notice" role="status">{{ notice }}</p>
    </section>
    <GConfirm v-model="confirmOpen" :title="pendingAction === 'delete' ? '删除脚本' : '放弃未保存修改？'"
      :content="confirmContent" :confirm-button-type="pendingAction === 'delete' ? 'danger' : 'primary'"
      confirm-text="继续" @confirm="confirmPendingAction" />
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
