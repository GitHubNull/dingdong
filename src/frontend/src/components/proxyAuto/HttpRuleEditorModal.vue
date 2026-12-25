<template>
  <GModal
    :model-value="modelValue"
    :title="editingExisting ? t('proxyAuto.http.editor.titleEdit') : t('proxyAuto.http.editor.titleAdd')"
    :width="640"
    :close-on-escape="!nestedOpen"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="rule-editor-body">
      <div class="rule-fields">
        <label class="field">
          <span>{{ t('proxyAuto.http.editor.item') }}</span>
          <GSelect v-model="form.item" class="field-select" :options="itemOptions" />
        </label>

        <label class="field">
          <span>{{ t('proxyAuto.http.editor.matchType') }}</span>
          <GSelect v-model="form.matchType" class="field-select" :options="matchTypeOptions" />
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.http.editor.name') }}</span>
          <input v-model="form.name" type="text" spellcheck="false" />
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.http.editor.matchExpression') }}</span>
          <textarea
            v-model="form.matchExpression"
            rows="2"
            spellcheck="false"
            :placeholder="t('proxyAuto.http.editor.matchPlaceholder')"
          ></textarea>
          <small v-if="form.item === 'requestHeader'">{{ t('proxyAuto.http.editor.headerAddHint') }}</small>
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.http.editor.replaceExpression') }}</span>
          <textarea
            v-model="form.replaceExpression"
            rows="2"
            spellcheck="false"
            :placeholder="t('proxyAuto.http.editor.replacePlaceholder')"
          ></textarea>
        </label>

        <label class="field full">
          <span>{{ t('proxyAuto.http.editor.comment') }}</span>
          <input v-model="form.comment" type="text" spellcheck="false" />
        </label>

        <p v-if="error" class="field-error full">{{ error }}</p>
      </div>

      <ProxyAutoTestPanel :kind="testKind" :rule="form" />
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
import type { ProxyAutoHttpRule, ProxyAutoTestKind } from '@/services/api'
import { HTTP_RULE_ITEM_OPTIONS, localRegexError } from './proxyAutoFormats'

const props = defineProps<{
  modelValue: boolean
  rule: ProxyAutoHttpRule | null
  editingExisting: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [rule: ProxyAutoHttpRule]
}>()

const { t } = useI18n()
const { open, close, nestedOpen } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const form = reactive<ProxyAutoHttpRule>({
  id: '',
  enabled: true,
  item: 'requestHeader',
  name: '',
  matchExpression: '',
  replaceExpression: '',
  matchType: 'literal',
  comment: ''
})
const error = ref('')

const itemOptions = computed(() =>
  HTTP_RULE_ITEM_OPTIONS.map(option => ({ value: option.value, label: t(option.labelKey) }))
)
const matchTypeOptions = computed(() => [
  { value: 'literal', label: t('proxyAuto.common.typeLiteral') },
  { value: 'regex', label: t('proxyAuto.common.typeRegex') }
])

const testKind = computed<ProxyAutoTestKind>(() =>
  form.item === 'responseHeader' || form.item === 'responseBody'
    ? 'httpResponse'
    : 'httpRequest'
)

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
  // 仅「请求头」允许空匹配（表示新增头，其余项目必须给出匹配表达式）。
  const allowEmptyMatch = form.item === 'requestHeader'
  if (!allowEmptyMatch && form.matchExpression.trim().length === 0) {
    error.value = t('proxyAuto.http.editor.errorEmptyMatch')
    return
  }
  if (form.matchType === 'regex' && form.matchExpression.trim()) {
    const regexError = localRegexError(form.matchExpression.trim())
    if (regexError) {
      error.value = t('proxyAuto.http.editor.errorRegex', { error: regexError })
      return
    }
  }
  emit('save', { ...form })
  emit('update:modelValue', false)
}
</script>

<style src="./ProxyAutoRuleEditorModal.styles.css"></style>
