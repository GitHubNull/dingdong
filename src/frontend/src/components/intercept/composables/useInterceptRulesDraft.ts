import { computed, reactive, ref } from 'vue'
import {
  cloneInterceptConfig,
  normalizeInterceptConfig
} from '@/components/panels/composables/interceptConfigMapper'
import {
  coerceRule,
  defaultRule,
  localRegexError,
  relationshipNeedsCondition,
  type RulePhase
} from '../interceptRuleFormats'
import type { InterceptConfig, InterceptHttpRule, InterceptRuleSection } from '@/services/api'
import { i18n } from '@/i18n'

export type RuleTab = 'request' | 'response' | 'websocket'

export function useInterceptRulesDraft(getConfig: () => InterceptConfig) {
  const draft = ref<InterceptConfig>(normalizeInterceptConfig(getConfig()))
  const activeTab = ref<RuleTab>('request')
  const selectedIds = reactive<Record<'request' | 'response', string>>({
    request: '',
    response: ''
  })
  const editorOpen = ref(false)
  const editingRule = ref<InterceptHttpRule | null>(null)
  const editingPhase = ref<RulePhase>('request')
  const editingExisting = ref(false)

  const reset = () => {
    draft.value = cloneInterceptConfig(normalizeInterceptConfig(getConfig()))
    activeTab.value = 'request'
    selectedIds.request = ''
    selectedIds.response = ''
    editorOpen.value = false
    editingRule.value = null
  }

  const sectionOf = (phase: RulePhase): InterceptRuleSection =>
    phase === 'request' ? draft.value.request : draft.value.response

  const tabPhase = (tab: RuleTab): RulePhase => (tab === 'response' ? 'response' : 'request')

  const selectedRule = computed<InterceptHttpRule | null>(() => {
    if (activeTab.value === 'websocket') return null
    const phase = tabPhase(activeTab.value)
    return sectionOf(phase).rules.find(rule => rule.id === selectedIds[phase]) || null
  })

  const firstEnabledId = (phase: RulePhase): string =>
    sectionOf(phase).rules.find(rule => rule.enabled)?.id || ''

  const editFirstEnabled = computed(() => {
    if (!editorOpen.value || !editingRule.value) return false
    const rules = sectionOf(editingPhase.value).rules
    const first = rules.find(rule => rule.enabled)
    if (!editingExisting.value) return !first
    return first?.id === editingRule.value.id
  })

  const openAdd = (phase: RulePhase) => {
    editingPhase.value = phase
    editingExisting.value = false
    editingRule.value = defaultRule(phase)
    editorOpen.value = true
  }

  const openEdit = () => {
    if (!selectedRule.value || activeTab.value === 'websocket') return
    editingPhase.value = tabPhase(activeTab.value)
    editingExisting.value = true
    editingRule.value = { ...selectedRule.value }
    editorOpen.value = true
  }

  const saveEditing = (rule: InterceptHttpRule) => {
    const rules = sectionOf(editingPhase.value).rules
    const normalized = coerceRule(rule)
    if (editingExisting.value) {
      const index = rules.findIndex(item => item.id === editingRule.value?.id)
      if (index > -1) rules[index] = normalized
    } else {
      normalized.id = `rule-${Date.now()}-${rules.length + 1}`
      rules.push(normalized)
      selectedIds[editingPhase.value] = normalized.id
    }
    editorOpen.value = false
    editingRule.value = null
  }

  const selectRule = (id: string) => {
    if (activeTab.value === 'websocket') return
    selectedIds[tabPhase(activeTab.value)] = id
  }

  const removeSelected = () => {
    if (!selectedRule.value || activeTab.value === 'websocket') return
    const phase = tabPhase(activeTab.value)
    const rules = sectionOf(phase).rules
    const index = rules.findIndex(rule => rule.id === selectedIds[phase])
    if (index > -1) rules.splice(index, 1)
    selectedIds[phase] = ''
  }

  const moveSelected = (delta: number) => {
    if (!selectedRule.value || activeTab.value === 'websocket') return
    const phase = tabPhase(activeTab.value)
    const rules = sectionOf(phase).rules
    const index = rules.findIndex(rule => rule.id === selectedIds[phase])
    const target = index + delta
    if (index < 0 || target < 0 || target >= rules.length) return
    const [rule] = rules.splice(index, 1)
    rules.splice(target, 0, rule)
  }

  const toggleRule = (id: string, enabled: boolean) => {
    if (activeTab.value === 'websocket') return
    const rule = sectionOf(tabPhase(activeTab.value)).rules.find(item => item.id === id)
    if (rule) rule.enabled = enabled
  }

  const setSectionEnabled = (phase: RulePhase, enabled: boolean) => {
    sectionOf(phase).enabled = enabled
  }

  const validate = (): string => {
    for (const phase of ['request', 'response'] as RulePhase[]) {
      const rules = sectionOf(phase).rules
      for (let index = 0; index < rules.length; index += 1) {
        const rule = rules[index]
        if (!rule.enabled) continue
        const phaseLabel = i18n.global.t(
          phase === 'request'
            ? 'proxy.intercept.rules.validation.phaseRequest'
            : 'proxy.intercept.rules.validation.phaseResponse'
        )
        const label = i18n.global.t('proxy.intercept.rules.validation.ruleLabel', {
          phase: phaseLabel,
          index: index + 1
        })
        if (relationshipNeedsCondition(rule.relationship)) {
          if (!rule.condition.trim()) {
            return i18n.global.t('proxy.intercept.rules.validation.empty', { label })
          }
          const error = localRegexError(rule.condition)
          if (error) {
            return i18n.global.t('proxy.intercept.rules.validation.regex', { label, error })
          }
        }
      }
    }
    return ''
  }

  return {
    draft,
    activeTab,
    selectedIds,
    selectedRule,
    editorOpen,
    editingRule,
    editingPhase,
    editingExisting,
    editFirstEnabled,
    firstEnabledId,
    reset,
    sectionOf,
    tabPhase,
    openAdd,
    openEdit,
    saveEditing,
    selectRule,
    removeSelected,
    moveSelected,
    toggleRule,
    setSectionEnabled,
    validate
  }
}
