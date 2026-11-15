<template>
  <div class="scope-panel">
    <header class="scope-header">
      <div>
        <h2 class="scope-title"><DdIcon name="dd-scope" size="18" />{{ t('target.scope.title') }}</h2>
        <p class="scope-description">{{ t('target.scope.description') }}</p>
      </div>
      <div class="scope-header-actions">
        <label class="advanced-toggle">
          <input
            type="checkbox"
            :checked="draft.advancedControl"
            :disabled="busy"
            @change="setAdvanced"
          />
          {{ t('target.scope.advanced') }}
        </label>
        <button type="button" class="header-btn" :disabled="busy || !dirty" @click="cancelDraft">
          <RiArrowGoBackLine size="15" />{{ t('target.scope.cancel') }}
        </button>
        <button type="button" class="header-btn primary" :disabled="busy || !dirty" @click="saveDraft">
          <RiSaveLine size="15" />{{ saving ? t('target.scope.saving') : t('target.scope.save') }}
        </button>
      </div>
    </header>

    <div class="scope-status">
      <span v-if="statusText" class="status-loading"><RiLoader4Line size="14" class="animate-spin" />{{ statusText }}</span>
      <span v-else-if="dirty" class="status-dirty">{{ t('target.scope.dirty') }}</span>
      <span v-else>{{ t('target.scope.saved') }}</span>
      <span v-if="notice" class="status-notice" aria-live="polite">{{ notice }}</span>
    </div>

    <p v-if="errorText" class="scope-error" role="alert">{{ errorText }}</p>

    <main class="scope-content">
      <TargetRuleTable
        :title="t('target.scope.includeTitle')"
        :rules="draft.includes"
        :advanced="draft.advancedControl"
        :selected-id="selectedKind === 'includes' ? selectedId : null"
        :busy="busy"
        pasteable
        @select="selectRule('includes', $event)"
        @add="openAdd('includes')"
        @edit="openEdit('includes', $event)"
        @remove="removeSelected('includes')"
        @toggle="toggleRule('includes', $event.rule, $event.enabled)"
        @paste="pasteUrls"
        @load="loadFromFile"
      />
      <TargetRuleTable
        :title="t('target.scope.excludeTitle')"
        :rules="draft.excludes"
        :advanced="draft.advancedControl"
        :selected-id="selectedKind === 'excludes' ? selectedId : null"
        :busy="busy"
        @select="selectRule('excludes', $event)"
        @add="openAdd('excludes')"
        @edit="openEdit('excludes', $event)"
        @remove="removeSelected('excludes')"
        @toggle="toggleRule('excludes', $event.rule, $event.enabled)"
      />
    </main>

    <TargetRuleModal
      v-model="modalOpen"
      :rule="editingRule"
      :advanced="draft.advancedControl"
      :kind="editingKind"
      @save="saveRule"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, ref } from 'vue'
import { RiArrowGoBackLine, RiLoader4Line, RiSaveLine } from '@remixicon/vue'
import { DdIcon } from '@/components/ui/icon'
import { apiService } from '@/services/api'
import type { ScopeRule } from '@/services/api'
import { scopeStore } from '@/stores/scope'

const { t } = useI18n()
import TargetRuleModal from './TargetRuleModal.vue'
import TargetRuleTable from './TargetRuleTable.vue'
import { cloneScopeRule, validateScopeConfig, type ScopeRuleKind } from './scopeRules'

const draft = scopeStore.draft
const busy = scopeStore.busy
const dirty = scopeStore.dirty
const saving = scopeStore.saving
const selectedKind = ref<ScopeRuleKind>('includes')
const selectedId = ref<string | null>(null)
const editingKind = ref<ScopeRuleKind>('includes')
const editingRule = ref<ScopeRule | null>(null)
const modalOpen = ref(false)
const localError = ref<string | null>(null)
const notice = ref('')
const errorText = computed(() => localError.value || scopeStore.lastError.value)
const statusText = computed(() => {
  if (scopeStore.loading.value) return t('target.scope.loading')
  if (scopeStore.loadingFile.value) return t('target.scope.loadingFile')
  if (scopeStore.pasting.value) return t('target.scope.loadingPaste')
  return ''
})

onMounted(() => {
  if (!scopeStore.initialized.value) void scopeStore.load()
})

function selectRule(kind: ScopeRuleKind, id: string) {
  selectedKind.value = kind
  selectedId.value = id
}

function openAdd(kind: ScopeRuleKind) {
  editingKind.value = kind
  editingRule.value = null
  modalOpen.value = true
}

function openEdit(kind: ScopeRuleKind, id?: string) {
  const ruleId = id ?? (selectedKind.value === kind ? selectedId.value : null)
  const rule = draft.value[kind].find((item: ScopeRule) => item.id === ruleId)
  if (!rule) return
  editingKind.value = kind
  editingRule.value = rule
  modalOpen.value = true
}

function saveRule(rule: ScopeRule) {
  scopeStore.upsertRule(editingKind.value, rule)
  selectRule(editingKind.value, rule.id)
  notice.value = t('target.scope.noticeRuleUpdated')
}

function removeSelected(kind: ScopeRuleKind) {
  if (selectedKind.value !== kind || !selectedId.value) return
  scopeStore.removeRule(kind, selectedId.value)
  selectedId.value = null
  notice.value = t('target.scope.noticeRuleRemoved')
}

function toggleRule(kind: ScopeRuleKind, rule: ScopeRule, enabled: boolean) {
  scopeStore.upsertRule(kind, { ...cloneScopeRule(rule), enabled })
  notice.value = t('target.scope.noticeRuleToggled')
}

function setAdvanced(event: Event) {
  scopeStore.setAdvancedControl((event.target as HTMLInputElement).checked)
  localError.value = null
}

async function pasteUrls() {
  notice.value = ''
  localError.value = null
  const count = await scopeStore.paste()
  if (count) notice.value = t('target.scope.noticeAdded', { count })
}

async function loadFromFile() {
  notice.value = ''
  localError.value = null
  try {
    const path = await apiService.openFileDialog([
      { name: t('target.scope.filterJson'), extensions: ['yaml', 'yml', 'json'] },
      { name: t('target.scope.filterAll'), extensions: ['*'] }
    ])
    if (!path) return
    if (await scopeStore.loadFile(path)) notice.value = t('target.scope.noticeFileLoaded')
  } catch (error) {
    localError.value = t('target.scope.openFileFail', { message: error instanceof Error ? error.message : String(error) })
  }
}

async function saveDraft() {
  notice.value = ''
  localError.value = validateScopeConfig(draft.value)
  if (localError.value) return
  if (await scopeStore.save()) notice.value = t('target.scope.noticeSaved')
}

function cancelDraft() {
  scopeStore.cancel()
  selectedId.value = null
  localError.value = null
  notice.value = t('target.scope.noticeDiscarded')
}
</script>

<style scoped>
.scope-panel {
  @apply flex h-full w-full flex-col overflow-hidden bg-gray-50;
}

.scope-header {
  @apply flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3;
}

.scope-title {
  @apply m-0 flex items-center gap-2 text-base font-semibold text-gray-900;
}

.scope-description {
  @apply mb-0 mt-1 text-xs text-gray-500;
}

.scope-header-actions {
  @apply flex flex-wrap items-center gap-2;
}

.advanced-toggle {
  @apply mr-2 flex cursor-pointer items-center gap-2 text-sm text-gray-700;
}

.header-btn {
  @apply inline-flex h-8 items-center gap-1 rounded border border-gray-300 bg-white px-3 text-sm text-gray-700
    hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40;
}

.header-btn.primary {
  @apply border-blue-600 bg-blue-600 text-white hover:bg-blue-700;
}

.scope-status {
  @apply flex min-h-8 flex-wrap items-center gap-3 px-4 text-xs text-gray-500;
}

.status-loading {
  @apply inline-flex items-center gap-1;
}

.status-dirty {
  @apply text-amber-600;
}

.status-notice {
  @apply text-green-600;
}

.scope-error {
  @apply mx-4 mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700;
}

.scope-content {
  @apply flex flex-1 flex-col gap-3 overflow-auto px-4 pb-4;
}
</style>
