<template>
  <GModal
    :model-value="modelValue"
    :title="editingExisting ? t('proxyAuto.tls.editor.titleEdit') : t('proxyAuto.tls.editor.titleAdd')"
    :width="480"
    :close-on-escape="!nestedOpen"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="rule-fields">
      <label class="field full">
        <span>{{ t('proxyAuto.tls.editor.host') }}</span>
        <input
          v-model="form.host"
          type="text"
          spellcheck="false"
          :placeholder="t('proxyAuto.tls.editor.hostPlaceholder')"
        />
      </label>

      <label class="field">
        <span>{{ t('proxyAuto.tls.editor.port') }}</span>
        <input
          v-model="form.port"
          type="text"
          spellcheck="false"
          :placeholder="t('proxyAuto.tls.editor.portPlaceholder')"
        />
      </label>

      <label class="field checkbox-field">
        <GCheckbox v-model="form.isRegex">{{ t('proxyAuto.tls.editor.isRegex') }}</GCheckbox>
      </label>

      <p v-if="error" class="field-error full">{{ error }}</p>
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
import { onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from '@/components/ui/feedback/GModal.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import type { ProxyAutoTlsEntry } from '@/services/api'
import { localRegexError } from './proxyAutoFormats'

const props = defineProps<{
  modelValue: boolean
  entry: ProxyAutoTlsEntry | null
  editingExisting: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [entry: ProxyAutoTlsEntry]
}>()

const { t } = useI18n()
const { open, close, nestedOpen } = useNestedModalGuard()
onMounted(open)
onUnmounted(close)

const form = reactive<ProxyAutoTlsEntry>({ id: '', enabled: true, host: '', port: '', isRegex: false })
const error = ref('')

watch(
  () => props.modelValue,
  visible => {
    if (!visible) return
    if (props.entry) Object.assign(form, { ...props.entry })
    error.value = ''
  }
)

const save = () => {
  error.value = ''
  if (!form.host.trim()) {
    error.value = t('proxyAuto.tls.editor.errorEmptyHost')
    return
  }
  if (form.isRegex) {
    const regexError = localRegexError(form.host.trim())
    if (regexError) {
      error.value = t('proxyAuto.tls.editor.errorRegex', { error: regexError })
      return
    }
  }
  const port = form.port.trim()
  if (port && (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)) {
    error.value = t('proxyAuto.tls.editor.errorPort', { port })
    return
  }
  emit('save', { ...form, host: form.host.trim(), port })
  emit('update:modelValue', false)
}
</script>

<style src="./ProxyAutoRuleEditorModal.styles.css"></style>
