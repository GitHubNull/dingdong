<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilterMatchIssue } from '@/services/api'
import { ipcApiService } from '@/services/api'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import type { MatchFilterConfig } from '@/composables/requestFilterTypes'
import {
  getDefaultMatchSimpleTemplate,
  getDefaultMatchYamlTemplate
} from '@/composables/matchConfigDefaults'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import { DdDownload, DdFileCode, DdFileText, DdFolderOpen, DdList } from '@/components/ui/icon/ddCompatIcons'

const props = defineProps<{ modelValue: MatchFilterConfig }>()
const emit = defineEmits<{ 'update:modelValue': [value: MatchFilterConfig] }>()

const { t } = useI18n()
const mode = ref<'simple' | 'yaml'>(props.modelValue.mode === 'yaml' ? 'yaml' : 'simple')
const simple = ref(props.modelValue.simple)
const yaml = ref(props.modelValue.yaml)
const validating = ref(false)
const parsedCount = ref<number | null>(null)
const notice = ref('')
const errorText = ref('')

const subTabs = computed(() => [
  { name: 'simple', label: t('filter.match.subSimple'), icon: DdList },
  { name: 'yaml', label: t('filter.match.subYaml'), icon: DdFileCode }
])
const text = computed({
  get: () => (mode.value === 'yaml' ? yaml.value : simple.value),
  set: (value: string) => {
    if (mode.value === 'yaml') yaml.value = value
    else simple.value = value
  }
})

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}
function formatIssue(issue: FilterMatchIssue): string {
  const message = issue.message === 'match configuration contains no rules'
    ? t('filter.match.noRules')
    : issue.message
  return issue.line ? t('filter.match.lineError', { line: issue.line, message }) : message
}
function switchMode(value: string): void {
  mode.value = value === 'yaml' ? 'yaml' : 'simple'
}
function fileFilters() {
  const isYaml = mode.value === 'yaml'
  return [
    {
      name: isYaml ? t('filter.match.fileYaml') : t('filter.match.fileSimple'),
      extensions: isYaml ? ['yaml', 'yml'] : ['txt', 'csv', 'conf']
    },
    { name: t('filter.match.allFiles'), extensions: ['*'] }
  ]
}
function clearStatus(): void {
  notice.value = ''
  errorText.value = ''
}
async function importFile(): Promise<void> {
  clearStatus()
  try {
    const path = await ipcApiService.openFileDialog(fileFilters())
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    text.value = decodeBase64Text(base64)
    notice.value = t('filter.match.imported')
  } catch (error) {
    errorText.value = t('filter.match.importFailed', { message: messageOf(error) })
  }
}
async function saveText(content: string, defaultPath: string, successKey: string): Promise<void> {
  clearStatus()
  try {
    const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(content), {
      defaultPath,
      filters: fileFilters()
    })
    if (path) notice.value = t(successKey)
  } catch (error) {
    errorText.value = t('filter.match.exportFailed', { message: messageOf(error) })
  }
}
async function exportFile(): Promise<void> {
  const isYaml = mode.value === 'yaml'
  await saveText(text.value, buildTimestampedFileName('dingdong-match-config', isYaml ? 'yaml' : 'txt'), 'filter.match.exported')
}
async function exportTemplate(): Promise<void> {
  const isYaml = mode.value === 'yaml'
  const content = isYaml ? getDefaultMatchYamlTemplate() : getDefaultMatchSimpleTemplate()
  await saveText(
    content,
    buildTimestampedFileName('dingdong-match-config-template', isYaml ? 'yaml' : 'txt'),
    'filter.match.templateExported'
  )
}
async function prepareForApply(): Promise<{ errors: string[]; ruleCount: number | null }> {
  clearStatus()
  parsedCount.value = null
  validating.value = true
  try {
    const result = await ipcApiService.validateFilterMatchConfig({
      enabled: true,
      mode: mode.value,
      simple: simple.value,
      yaml: yaml.value
    })
    if (result.errors.length) return { errors: result.errors.map(formatIssue), ruleCount: null }
    parsedCount.value = result.ruleCount
    return { errors: [], ruleCount: result.ruleCount }
  } catch (error) {
    return { errors: [messageOf(error)], ruleCount: null }
  } finally {
    validating.value = false
  }
}

watch(() => props.modelValue, value => {
  const nextMode = value.mode === 'yaml' ? 'yaml' : 'simple'
  if (value.mode === mode.value && nextMode === mode.value && value.simple === simple.value && value.yaml === yaml.value) return
  if (nextMode !== mode.value) mode.value = nextMode
  if (value.simple !== simple.value) simple.value = value.simple
  if (value.yaml !== yaml.value) yaml.value = value.yaml
})
watch([simple, yaml, mode], () => {
  parsedCount.value = null
  if (
    simple.value === props.modelValue.simple &&
    yaml.value === props.modelValue.yaml &&
    mode.value === props.modelValue.mode
  ) return
  emit('update:modelValue', {
    ...props.modelValue,
    mode: mode.value,
    simple: simple.value,
    yaml: yaml.value
  })
})

defineExpose({ prepareForApply })
</script>

<template>
  <div class="match-editor">
    <div class="match-toolbar">
      <GTabs class="match-tabs" :tabs="subTabs" :model-value="mode" compact @update:model-value="switchMode" />
      <div class="match-actions">
        <GButton variant="toolbar" size="sm" @click="importFile">
          <template #icon><DdFolderOpen size="14" /></template>{{ t('filter.match.import') }}
        </GButton>
        <GButton variant="toolbar" size="sm" @click="exportFile">
          <template #icon><DdDownload size="14" /></template>{{ t('filter.match.export') }}
        </GButton>
        <GButton variant="toolbar" size="sm" @click="exportTemplate">
          <template #icon><DdFileText size="14" /></template>{{ t('filter.match.exportTemplate') }}
        </GButton>
      </div>
    </div>
    <div class="match-body">
      <aside class="syntax-card">
        <div class="syntax-heading">
          <span>{{ t('filter.match.syntaxTitle') }}</span>
          <span class="server-badge">{{ t('filter.match.backgroundBadge') }}</span>
        </div>
        <p>{{ mode === 'yaml' ? t('filter.match.yamlHint') : t('filter.match.simpleHint') }}</p>
        <ul v-if="mode === 'yaml'">
          <li>{{ t('filter.match.syntaxYaml') }}</li>
          <li>{{ t('filter.match.syntaxLocation') }}</li>
          <li>{{ t('filter.match.syntaxExpr') }}</li>
          <li>{{ t('filter.match.syntaxLogic') }}</li>
        </ul>
        <ul v-else>
          <li>{{ t('filter.match.syntaxColumns') }}</li>
          <li>{{ t('filter.match.syntaxWildcard') }}</li>
          <li>{{ t('filter.match.syntaxQuick') }}</li>
          <li>{{ t('filter.match.syntaxComment') }}</li>
          <li>{{ t('filter.match.syntaxLocation') }}</li>
          <li>{{ t('filter.match.syntaxExpr') }}</li>
          <li>{{ t('filter.match.syntaxLogic') }}</li>
        </ul>
      </aside>
      <div class="editor-panel">
        <label class="editor-label" for="match-config-textarea">{{ t('filter.match.editorLabel') }}</label>
        <textarea
          id="match-config-textarea"
          v-model="text"
          class="editor-textarea"
          spellcheck="false"
          :aria-label="t('filter.match.editorLabel')"
        ></textarea>
      </div>
    </div>
    <div class="match-foot">
      <span>{{ t('filter.match.applyHint') }}</span>
      <span v-if="validating" class="foot-pending">{{ t('filter.match.validating') }}</span>
      <span v-else-if="parsedCount !== null" class="foot-ok">{{ t('filter.match.parsed', { count: parsedCount }) }}</span>
      <span v-if="errorText" class="foot-error">{{ errorText }}</span>
      <span v-if="notice" class="foot-notice">{{ notice }}</span>
    </div>
  </div>
</template>

<style scoped>
.match-editor { @apply flex h-full min-h-0 flex-col gap-3; }
.match-toolbar { @apply flex flex-wrap items-center justify-between gap-2; }
.match-tabs { @apply h-auto shrink-0; }
.match-tabs :deep(.g-tabs__content) { @apply hidden; }
.match-actions { @apply flex flex-wrap items-center gap-2; }
.match-body { @apply flex min-h-0 flex-1 flex-col gap-3 lg:flex-row; }
.syntax-card { @apply flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3 text-xs leading-5 text-gray-600 lg:w-72 lg:shrink-0 lg:overflow-y-auto; }
.syntax-heading { @apply flex items-center justify-between gap-2 text-sm font-semibold text-gray-800; }
.server-badge { @apply rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700; }
.syntax-card ul { @apply ml-4 list-disc space-y-1; }
.editor-panel { @apply flex min-h-0 flex-1 flex-col gap-1.5; }
.editor-label { @apply text-xs font-medium text-gray-600; }
.editor-textarea { @apply min-h-[280px] flex-1 resize-none rounded-lg border border-gray-300 bg-white p-3 text-xs leading-5 text-gray-800 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500 focus:ring-opacity-20; font-family: var(--font-mono); }
.match-foot { @apply flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500; }
.foot-pending { @apply text-amber-600; }
.foot-ok { @apply font-medium text-green-600; }
.foot-notice { @apply text-blue-600; }
.foot-error { @apply text-red-600; }
</style>
