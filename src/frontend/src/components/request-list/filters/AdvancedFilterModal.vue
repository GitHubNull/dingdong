<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AdvancedFilterMode, AdvancedSearchConfig, FilterConfig, ScriptFilterConfig } from '@/composables/requestFilterTypes'
import { navigationStore } from '@/stores/navigation'
import GButton from '@/components/ui/basic/GButton.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import { RiCheckLine, RiCodeLine, RiFilterLine, RiRefreshLine } from '@remixicon/vue'
import AdvancedMetadataFilterForm from './AdvancedMetadataFilterForm.vue'
import AdvancedSearchFilterForm from './AdvancedSearchFilterForm.vue'
import GoScriptFilterEditor from './GoScriptFilterEditor.vue'
import { createDefaultFilterConfig, normalizeFilterConfig, validateFilterConfig } from './filterFormUtils'

const props = withDefaults(
  defineProps<{ modelValue: boolean; filters: FilterConfig; title?: string }>(),
  { title: undefined }
)
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  apply: [filters: FilterConfig]
}>()

const { t } = useI18n()
const tabs = computed(() => [
  { name: 'settings', label: t('filter.modal.tabSettings'), icon: RiFilterLine },
  { name: 'script', label: t('filter.modal.tabScript'), icon: RiCodeLine }
])
const activeTab = ref<AdvancedFilterMode>('settings')
const draft = ref<FilterConfig>(createDefaultFilterConfig())
const errors = ref<string[]>([])
const errorRef = ref<HTMLElement | null>(null)
const goEditorRef = ref<{ prepareForApply: () => Promise<void> } | null>(null)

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
function updateScript(value: ScriptFilterConfig) {
  draft.value = normalizeFilterConfig({ ...draft.value, script: value })
}
async function applyDraft() {
  const candidate = normalizeFilterConfig({ ...draft.value, advancedMode: activeTab.value })
  errors.value = validateFilterConfig(candidate)
  if (errors.value.length) {
    await nextTick()
    errorRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    return
  }
  if (activeTab.value === 'script') {
    try {
      await goEditorRef.value?.prepareForApply()
    } catch (error) {
      errors.value = [t('filter.modal.syncScriptFailed', { message: error instanceof Error ? error.message : String(error) })]
      await nextTick()
      errorRef.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return
    }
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
  draft.value = normalizeFilterConfig(props.filters)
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
        <AdvancedMetadataFilterForm v-model="draft" @open-target="openTargetScope" />
        <AdvancedSearchFilterForm :model-value="draft.advancedSearch" @update:model-value="updateSearch" />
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
        <template #icon><RiRefreshLine size="14" /></template>{{ t('filter.modal.resetDraft') }}
      </GButton>
      <GButton variant="action" size="sm" @click="close">{{ t('filter.modal.cancel') }}</GButton>
      <GButton size="sm" @click="applyDraft">
        <template #icon><RiCheckLine size="14" /></template>{{ t('filter.modal.apply') }}
      </GButton>
    </template>
  </GModal>
</template>

<style scoped>
.advanced-filter-content { @apply flex h-full min-h-0 flex-col gap-3 p-3; }
.advanced-filter-tabs { @apply h-auto shrink-0; }
.advanced-filter-tabs :deep(.g-tabs__content) { @apply hidden; }
.settings-panel { @apply flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-1; }
.script-panel { @apply min-h-0 flex-1 overflow-hidden pt-1; }
.validation-errors { @apply max-h-24 shrink-0 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-700; }
.validation-errors ul { @apply ml-5 list-disc; }
</style>
