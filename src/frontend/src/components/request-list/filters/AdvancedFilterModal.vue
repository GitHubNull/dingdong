<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type {
  AdvancedFilterMode,
  AdvancedSearchConfig,
  FilterConfig,
  MatchFilterConfig,
  ScriptFilterConfig
} from '@/composables/requestFilterTypes'
import { navigationStore } from '@/stores/navigation'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import { DdBraces, DdCheck, DdCode, DdFilter, DdRefresh } from '@/components/ui/icon/ddCompatIcons'
import AdvancedMetadataFilterForm from './AdvancedMetadataFilterForm.vue'
import AdvancedSearchFilterForm from './AdvancedSearchFilterForm.vue'
import GoScriptFilterEditor from './GoScriptFilterEditor.vue'
import MatchConfigEditor from './MatchConfigEditor.vue'
import { localizeDefaultMatchTemplates } from '@/composables/matchConfigDefaults'
import { createDefaultFilterConfig, normalizeFilterConfig, validateFilterConfig } from './filterFormUtils'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    filters: FilterConfig
    title?: string
    surface?: 'httpHistory' | 'traffic'
  }>(),
  { title: undefined, surface: 'httpHistory' }
)
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  apply: [filters: FilterConfig]
}>()

const { t } = useI18n()
const tabs = computed(() => [
  { name: 'settings', label: t('filter.modal.tabSettings'), icon: DdFilter },
  { name: 'match', label: t('filter.modal.tabMatch'), icon: DdBraces },
  { name: 'script', label: t('filter.modal.tabScript'), icon: DdCode }
])
const activeTab = ref<AdvancedFilterMode>('settings')
const draft = ref<FilterConfig>(createDefaultFilterConfig())
const errors = ref<string[]>([])
const errorRef = ref<HTMLElement | null>(null)
const goEditorRef = ref<{ prepareForApply: () => Promise<void> } | null>(null)
const matchEditorRef = ref<{ prepareForApply: () => Promise<{ errors: string[]; ruleCount: number | null }> } | null>(null)

function close() {
  emit('update:modelValue', false)
}
function resetDraft() {
  draft.value = createDefaultFilterConfig()
  errors.value = []
}
function updateSearch(value: AdvancedSearchConfig) {
  draft.value = normalizeFilterConfig({ ...draft.value, advancedSearch: value })
}
function updateMatch(value: MatchFilterConfig) {
  draft.value = normalizeFilterConfig({ ...draft.value, match: value })
}
function updateScript(value: ScriptFilterConfig) {
  draft.value = normalizeFilterConfig({ ...draft.value, script: value })
}
async function showErrors(messages: string[]) {
  errors.value = messages
  await nextTick()
  errorRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
async function applyDraft() {
  const isMatch = activeTab.value === 'match'
  const candidate = normalizeFilterConfig({
    ...draft.value,
    advancedMode: activeTab.value,
    match: isMatch ? { ...draft.value.match, enabled: true } : draft.value.match
  })
  const validationErrors = validateFilterConfig(candidate)
  if (validationErrors.length) {
    await showErrors(validationErrors)
    return
  }
  let matchRuleCount: number | null = null
  if (isMatch) {
    const result = await matchEditorRef.value?.prepareForApply()
    const matchErrors = result?.errors ?? []
    if (matchErrors.length) {
      await showErrors(matchErrors)
      return
    }
    matchRuleCount = result?.ruleCount ?? null
  }
  if (activeTab.value === 'script') {
    try {
      await goEditorRef.value?.prepareForApply()
    } catch (error) {
      await showErrors([
        t('filter.modal.syncScriptFailed', { message: error instanceof Error ? error.message : String(error) })
      ])
      return
    }
  }
  if (isMatch) {
    const nextMatch = { ...candidate.match }
    delete nextMatch.ruleCount
    if (matchRuleCount !== null) nextMatch.ruleCount = matchRuleCount
    candidate.match = nextMatch
  }
  draft.value = candidate
  emit('apply', candidate)
  close()
}
function openTargetScope() {
  navigationStore.openModule('target')
  close()
}
watch(() => props.modelValue, open => {
  if (!open) return
  const normalized = normalizeFilterConfig(props.filters)
  const localized = { ...normalized, match: localizeDefaultMatchTemplates(normalized.match) }
  draft.value = props.surface === 'httpHistory'
    ? { ...localized, source: '', pluginName: '' }
    : localized
  errors.value = []
  activeTab.value = draft.value.advancedMode
})
</script>

<template>
  <GModal :model-value="modelValue" :title="title" size="xlarge" :mask-closable="false" compact
    body-class="g-modal__body--flush bg-gray-50" @update:model-value="!$event && close()">
    <div class="advanced-filter-content">
      <GTabs v-model="activeTab" :tabs="tabs" compact class="advanced-filter-tabs" />
      <div v-show="activeTab === 'settings'" class="settings-panel">
        <AdvancedMetadataFilterForm v-model="draft" :surface="surface" @open-target="openTargetScope" />
        <AdvancedSearchFilterForm :model-value="draft.advancedSearch" @update:model-value="updateSearch" />
      </div>
      <div v-show="activeTab === 'match'" class="match-panel">
        <MatchConfigEditor ref="matchEditorRef" :model-value="draft.match" @update:model-value="updateMatch" />
      </div>
      <div v-show="activeTab === 'script'" class="script-panel">
        <GoScriptFilterEditor ref="goEditorRef" :model-value="draft.script" @update:model-value="updateScript" />
      </div>
      <div v-if="errors.length" ref="errorRef" class="validation-errors" role="alert">
        <strong>{{ t('filter.modal.fixErrors') }}</strong>
        <ul><li v-for="error in errors" :key="error">{{ error }}</li></ul>
      </div>
    </div>
    <template #footer>
      <GButton variant="toolbar" size="sm" class="mr-auto" @click="resetDraft">
        <template #icon><DdRefresh size="14" /></template>{{ t('filter.modal.resetDraft') }}
      </GButton>
      <GButton variant="action" size="sm" @click="close">{{ t('filter.modal.cancel') }}</GButton>
      <GButton size="sm" @click="applyDraft">
        <template #icon><DdCheck size="14" /></template>{{ t('filter.modal.apply') }}
      </GButton>
    </template>
  </GModal>
</template>

<style scoped>
.advanced-filter-content { @apply flex h-full min-h-0 flex-col gap-3 p-3; }
.advanced-filter-tabs { @apply h-auto shrink-0; }
.advanced-filter-tabs :deep(.g-tabs__content) { @apply hidden; }
.settings-panel { @apply flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-1; }
.match-panel { @apply flex min-h-0 flex-1 flex-col overflow-hidden pt-1; }
.script-panel { @apply min-h-0 flex-1 overflow-hidden pt-1; }
.validation-errors { @apply max-h-24 shrink-0 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700; }
.validation-errors ul { @apply ml-5 list-disc; }
</style>
