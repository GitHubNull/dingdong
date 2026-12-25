<template>
  <GModal
    :model-value="modelValue"
    :title="editingExisting ? t('proxyAuto.ws.editor.titleEdit') : t('proxyAuto.ws.editor.titleAdd')"
    :width="640"
    :close-on-escape="!nestedOpen"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="rule-editor-body">
      <div class="rule-fields">
        <label class="field">
          <span>{{ t('proxyAuto.ws.editor.direction') }}</span>
          <GSelect v-model="form.direction" class="field-select" :options="directionOptions" />
        </label>

        <label class="field">
          <span>{{ t('proxyAuto.ws.editor.matchType') }}</span>
          <GSelect v-model="form.matchType" class="field-select" :options="matchTypeOptions" />
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.ws.editor.matchExpression') }}</span>
          <textarea
            v-model="form.matchExpression"
            rows="2"
            spellcheck="false"
            :placeholder="t('proxyAuto.ws.editor.matchPlaceholder')"
          ></textarea>
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.ws.editor.replaceExpression') }}</span>
          <textarea
            v-model="form.replaceExpression"
            rows="2"
            spellcheck="false"
            :placeholder="t('proxyAuto.ws.editor.replacePlaceholder')"
          ></textarea>
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.ws.editor.comment') }}</span>
          <input v-model="form.comment" type="text" spellcheck="false" />
        </label>

        <p v-if="error" class="field-error full">{{ error }}</p>
      </div>

      <ProxyAutoTestPanel kind="ws" :rule="form" />
    </div>

    <template #footer>
      <button type="button" class="footer-btn" @click="emit('update:modelValue', false)">
        {{ t('proxyAuto.common.cancel') }}
      </button>
      <button type="button" class="footer-btn primary" @click="save">
        {{ t('proxyAuto.common.save') }}
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import ProxyAutoTestPanel from './ProxyAutoTestPanel.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import type { ProxyAutoWsRule } from '@/services/api'
import { WS_DIRECTION_OPTIONS, localRegexError } from './proxyAutoFormats'

const props = defineProps<{
  modelValue: boolean
  rule: ProxyAutoWsRule | null
  editingExisting: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [rule: ProxyAutoWsRule]
}>()

const { t } = useI18n()
const { open, close, nestedOpen } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const form = reactive<ProxyAutoWsRule>({
  id: '',
  enabled: true,
  direction: 'clientToServer',
  matchExpression: '',
  replaceExpression: '',
  matchType: 'literal',
  comment: ''
})
const error = ref('')

const directionOptions = computed(() =>
  WS_DIRECTION_OPTIONS.map(option => ({ value: option.value, label: t(option.labelKey) }))
)
const matchTypeOptions = computed(() => [
  { value: 'literal', label: t('proxyAuto.common.typeLiteral') },
  { value: 'regex', label: t('proxyAuto.common.typeRegex') }
])

watch(
  () => props.modelValue,
  visible => {
    if (!visible) return
    if (props.rule) Object.assign(form, { ...props.rule })
    error.value = ''
  }
)

const save = () => {
  error.value = ''
  if (!form.matchExpression.trim()) {
    error.value = t('proxyAuto.ws.editor.errorEmptyMatch')
    return
  }
  if (form.matchType === 'regex') {
    const regexError = localRegexError(form.matchExpression.trim())
    if (regexError) {
      error.value = t('proxyAuto.ws.editor.errorRegex', { error: regexError })
      return
    }
  }
  emit('save', { ...form })
  emit('update:modelValue', false)
}
</script>

<style src="./ProxyAutoRuleEditorModal.styles.css"></style>
