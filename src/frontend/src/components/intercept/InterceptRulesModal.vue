<template>
  <GModal
    :model-value="visible"
    :title="t('proxy.intercept.rules.title')"
    :width="980"
    :height="660"
    body-class="g-modal__body--flush"
    :close-on-escape="!nestedOpen"
    @update:model-value="handleVisibleChange"
  >
    <div class="rules-modal">
      <InterceptRulesEditor
        ref="editorRef"
        :config="config"
        :intercept-enabled="interceptEnabled"
      />
    </div>

    <template #footer>
      <span v-if="localError || saveError" class="footer-error">{{ localError || saveError }}</span>
      <button type="button" class="footer-btn" @click="emit('close')">
        {{ t('proxy.intercept.rules.cancel') }}
      </button>
      <button type="button" class="footer-btn primary" @click="save">
        {{ t('proxy.intercept.rules.save') }}
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import InterceptRulesEditor from './InterceptRulesEditor.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import type { InterceptConfig } from '@/services/api'

const props = defineProps<{
  visible: boolean
  config: InterceptConfig
  saveError?: string
  interceptEnabled: boolean
}>()

const emit = defineEmits<{
  close: []
  save: [config: InterceptConfig]
}>()

const { t } = useI18n()
const { nestedOpen } = useNestedModalGuard()
const localError = ref('')

interface RulesEditorExposed {
  validate: () => string
  reset: () => void
  snapshot: () => InterceptConfig
}

const editorRef = ref<RulesEditorExposed | null>(null)

watch(() => props.visible, visible => {
  if (!visible) return
  localError.value = ''
  void nextTick(() => editorRef.value?.reset())
})

const handleVisibleChange = (visible: boolean) => {
  if (!visible) emit('close')
}

const save = () => {
  const error = editorRef.value?.validate() ?? ''
  localError.value = error
  if (error) return
  const snapshot = editorRef.value?.snapshot()
  if (snapshot) emit('save', snapshot)
}
</script>

<style scoped src="./InterceptRulesModal.styles.css"></style>
