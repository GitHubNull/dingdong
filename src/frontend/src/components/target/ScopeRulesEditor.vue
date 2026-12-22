<template>
  <div class="scope-editor">
    <div class="scope-editor__toolbar">
      <label class="advanced-toggle">
        <input
          type="checkbox"
          :checked="modelValue.advancedControl"
          :disabled="busy"
          @change="setAdvanced"
        />
        {{ t('target.scope.advanced') }}
      </label>
      <span v-if="localNotice" class="notice" aria-live="polite">{{ localNotice }}</span>
      <span v-if="localError" class="error" role="alert">{{ localError }}</span>
    </div>

    <TargetRuleTable
      :title="t('target.scope.includeTitle')"
      :rules="modelValue.includes"
      :advanced="modelValue.advancedControl"
      :selected-id="selectedKind === 'includes' ? selectedId : null"
      :busy="busy"
      pasteable
      @select="selectRule('includes', $event)"
      @add="openAdd('includes')"
      @edit="openEdit('includes', $event)"
      @remove="removeSelected('includes')"
      @toggle="toggleRule('includes', $event.rule, $event.enabled)"
      @paste="pasteUrls"
      @export="exportSection('includes')"
      @import="requestImport('includes')"
    />
    <TargetRuleTable
      :title="t('target.scope.excludeTitle')"
      :rules="modelValue.excludes"
      :advanced="modelValue.advancedControl"
      :selected-id="selectedKind === 'excludes' ? selectedId : null"
      :busy="busy"
      fill
      @select="selectRule('excludes', $event)"
      @add="openAdd('excludes')"
      @edit="openEdit('excludes', $event)"
      @remove="removeSelected('excludes')"
      @toggle="toggleRule('excludes', $event.rule, $event.enabled)"
      @export="exportSection('excludes')"
      @import="requestImport('excludes')"
    />

    <TargetRuleModal
      v-model="modalOpen"
      :rule="editingRule"
      :advanced="modelValue.advancedControl"
      :kind="editingKind"
      @save="saveRule"
    />

    <ScopeImportModeDialog
      v-model="dialogOpen"
      :count="pendingRules.length"
      @select="applyImport"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiService } from '@/services/api'
import type { ScopeConfig, ScopeRule } from '@/services/api'
import {
  cloneScopeConfig,
  cloneScopeRule,
  parsePastedUrls,
  type ScopeRuleKind
} from './scopeRules'
import ScopeImportModeDialog from './ScopeImportModeDialog.vue'
import TargetRuleModal from './TargetRuleModal.vue'
import TargetRuleTable from './TargetRuleTable.vue'
import { useScopeSectionIo } from './useScopeSectionIo'
import { targetViewStore } from '@/stores/targetView'

const { t } = useI18n()

const props = withDefaults(
  defineProps<{ modelValue: ScopeConfig; busy?: boolean }>(),
  { busy: false }
)

const emit = defineEmits<{
  'update:modelValue': [value: ScopeConfig]
  notice: [message: string]
}>()

const selectedKind = targetViewStore.scopeSelectedKind
const selectedId = targetViewStore.scopeSelectedId
const editingKind = ref<ScopeRuleKind>('includes')
const editingRule = ref<ScopeRule | null>(null)
const modalOpen = ref(false)
const localNotice = ref('')
const localError = ref('')

const {
  dialogOpen,
  pendingRules,
  exportSection,
  requestImport,
  applyImport
} = useScopeSectionIo({
  config: () => props.modelValue,
  commit,
  notice: setNotice,
  fail: (message) => {
    localNotice.value = ''
    localError.value = message
  }
})

function commit(next: ScopeConfig): void {
  emit('update:modelValue', cloneScopeConfig(next))
}

function setNotice(message: string): void {
  localError.value = ''
  localNotice.value = message
  emit('notice', message)
}

function selectRule(kind: ScopeRuleKind, id: string): void {
  selectedKind.value = kind
  selectedId.value = id
}

function openAdd(kind: ScopeRuleKind): void {
  editingKind.value = kind
  editingRule.value = null
  modalOpen.value = true
}

function openEdit(kind: ScopeRuleKind, id?: string): void {
  const ruleId = id ?? (selectedKind.value === kind ? selectedId.value : null)
  const rule = props.modelValue[kind].find((item) => item.id === ruleId)
  if (!rule) return
  editingKind.value = kind
  editingRule.value = rule
  modalOpen.value = true
}

function saveRule(rule: ScopeRule): void {
  const rules = props.modelValue[editingKind.value].map(cloneScopeRule)
  const index = rules.findIndex((item) => item.id === rule.id)
  if (index >= 0) rules[index] = cloneScopeRule(rule)
  else rules.push(cloneScopeRule(rule))
  commit({ ...cloneScopeConfig(props.modelValue), [editingKind.value]: rules })
  selectRule(editingKind.value, rule.id)
  setNotice(t('target.scope.noticeRuleUpdated'))
}

function removeSelected(kind: ScopeRuleKind): void {
  if (selectedKind.value !== kind || !selectedId.value) return
  const next = cloneScopeConfig(props.modelValue)
  next[kind] = next[kind].filter((rule) => rule.id !== selectedId.value)
  commit(next)
  selectedId.value = null
  setNotice(t('target.scope.noticeRuleRemoved'))
}

function toggleRule(kind: ScopeRuleKind, rule: ScopeRule, enabled: boolean): void {
  const rules = props.modelValue[kind].map((item) =>
    item.id === rule.id ? { ...cloneScopeRule(item), enabled } : cloneScopeRule(item)
  )
  commit({ ...cloneScopeConfig(props.modelValue), [kind]: rules })
  setNotice(t('target.scope.noticeRuleToggled'))
}

function setAdvanced(event: Event): void {
  commit({
    ...cloneScopeConfig(props.modelValue),
    advancedControl: (event.target as HTMLInputElement).checked
  })
  localError.value = ''
}

async function pasteUrls(): Promise<void> {
  localNotice.value = ''
  localError.value = ''
  try {
    const text = await apiService.readClipboardText()
    const result = parsePastedUrls(text)
    if (result.errors.length) {
      localError.value = result.errors.join('；')
      return
    }
    if (!result.rules.length) {
      localError.value = t('target.scopeErr.clipboardEmpty')
      return
    }
    commit({
      ...cloneScopeConfig(props.modelValue),
      includes: [
        ...props.modelValue.includes.map(cloneScopeRule),
        ...result.rules
      ]
    })
    setNotice(t('target.scope.noticeAdded', { count: result.rules.length }))
  } catch (cause) {
    localError.value = t('target.scopeErr.clipboardReadFail', {
      msg: cause instanceof Error ? cause.message : String(cause)
    })
  }
}
</script>

<style scoped>
.scope-editor {
  @apply flex flex-1 flex-col gap-3 min-h-0;
}
.scope-editor__toolbar {
  @apply flex flex-wrap items-center gap-3 shrink-0;
}
.advanced-toggle {
  @apply flex cursor-pointer items-center gap-2 text-sm text-gray-700;
}
.notice {
  @apply text-xs text-green-600;
}
.error {
  @apply text-xs text-red-600;
}
</style>