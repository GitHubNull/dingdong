<template>
  <GModal
    :model-value="modelValue"
    :title="editingExisting ? t('proxy.intercept.rules.editor.titleEdit') : t('proxy.intercept.rules.editor.titleAdd')"
    :width="560"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="rule-fields">
      <label class="field">
        <span>{{ t('proxy.intercept.rules.editor.operator') }}</span>
        <select v-model="form.operator" :disabled="isFirstEnabled">
          <option v-for="option in OPERATOR_OPTIONS" :key="option.value" :value="option.value">
            {{ t(option.labelKey) }}
          </option>
        </select>
        <small v-if="isFirstEnabled">{{ t('proxy.intercept.rules.editor.firstOperatorHint') }}</small>
      </label>

      <label class="field">
        <span>{{ t('proxy.intercept.rules.editor.matchType') }}</span>
        <select v-model="form.matchType" @change="onMatchTypeChange">
          <option v-for="option in typeOptions" :key="option.value" :value="option.value">
            {{ t(option.labelKey) }}
          </option>
        </select>
      </label>

      <label class="field full">
        <span>{{ t('proxy.intercept.rules.editor.relationship') }}</span>
        <select v-model="form.relationship" @change="onRelationshipChange">
          <option v-for="option in relationOptions" :key="option.value" :value="option.value">
            {{ t(option.labelKey) }}
          </option>
        </select>
      </label>

      <label v-if="needsCondition" class="field full">
        <span>{{ t('proxy.intercept.rules.editor.condition') }}</span>
        <textarea
          v-model="form.condition"
          rows="3"
          spellcheck="false"
          :placeholder="t('proxy.intercept.rules.editor.conditionPlaceholder')"
        ></textarea>
        <small>{{ t('proxy.intercept.rules.editor.conditionHint') }}</small>
      </label>

      <p v-if="error" class="field-error full">{{ error }}</p>
    </div>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">
        {{ t('proxy.intercept.rules.cancel') }}
      </button>
      <button type="button" class="footer-btn primary" @click="save">
        {{ t('proxy.intercept.rules.editor.save') }}
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import type { InterceptHttpRule } from '@/services/api'
import {
  OPERATOR_OPTIONS,
  coerceRule,
  localRegexError,
  matchTypeOptions,
  relationshipNeedsCondition,
  relationshipOptions,
  type RulePhase
} from './interceptRuleFormats'

const props = defineProps<{
  modelValue: boolean
  rule: InterceptHttpRule | null
  phase: RulePhase
  isFirstEnabled: boolean
  editingExisting: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [rule: InterceptHttpRule]
}>()

const { t } = useI18n()
const { open, close } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const form = reactive<InterceptHttpRule>({
  id: '',
  enabled: true,
  operator: 'and',
  matchType: 'url',
  relationship: 'matches',
  condition: ''
})
const error = ref('')

const typeOptions = computed(() => matchTypeOptions(props.phase))
const relationOptions = computed(() => relationshipOptions(form.matchType))
const needsCondition = computed(() => relationshipNeedsCondition(form.relationship))

const load = () => {
  const rule = props.rule
  if (rule) Object.assign(form, coerceRule({ ...rule }))
  error.value = ''
}

watch(() => props.modelValue, visible => {
  if (visible) load()
})

const onMatchTypeChange = () => {
  Object.assign(form, coerceRule(form))
  error.value = ''
}

const onRelationshipChange = () => {
  if (!needsCondition.value) form.condition = ''
  error.value = ''
}

const save = () => {
  const rule = coerceRule({ ...form })
  if (relationshipNeedsCondition(rule.relationship)) {
    if (!rule.condition.trim()) {
      error.value = t('proxy.intercept.rules.editor.errorEmpty')
      return
    }
    const regexError = localRegexError(rule.condition)
    if (regexError) {
      error.value = t('proxy.intercept.rules.editor.errorRegex', { error: regexError })
      return
    }
  }
  emit('save', rule)
  emit('update:modelValue', false)
}

</script>

<style scoped src="./InterceptRuleEditorModal.styles.css"></style>
