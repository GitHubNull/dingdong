<template>
  <GModal
    :model-value="visible"
    :title="t('proxyAuto.title')"
    :width="1024"
    :height="680"
    body-class="g-modal__body--flush"
    :close-on-escape="!nestedOpen"
    @update:model-value="handleVisibleChange"
  >
    <template #header-actions>
      <ProxyAutoGearMenu @restore="restoreDefaults" @load="confirmLoad" @save="exportSettings" />
    </template>

    <div class="proxy-auto-modal">
      <p class="modal-desc">{{ t('proxyAuto.desc') }}</p>
      <ProxyAutoEditor ref="editorRef" :config="config" @import="confirmLoad" />
    </div>

    <template #footer>
      <span v-if="localError || saveError" class="footer-error">{{ localError || saveError }}</span>
      <button type="button" class="footer-btn" @click="emit('close')">
        {{ t('proxyAuto.common.cancel') }}
      </button>
      <button type="button" class="footer-btn primary" @click="save">
        {{ t('proxyAuto.common.save') }}
      </button>
    </template>

    <GConfirm
      v-model="loadConfirmOpen"
      :content="t('proxyAuto.gear.loadConfirm')"
      @confirm="loadSettings"
    />
  </GModal>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import ProxyAutoEditor from './ProxyAutoEditor.vue'
import ProxyAutoGearMenu from './ProxyAutoGearMenu.vue'
import { useNestedModalGuard } from '@/components/intruder/useNestedModalGuard'
import { toast } from '@/composables/useToast'
import { normalizeProxyAutoConfig, type ProxyAutoConfig } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

const props = defineProps<{
  visible: boolean
  config: ProxyAutoConfig
  saveError?: string
}>()

const emit = defineEmits<{
  close: []
  save: [config: ProxyAutoConfig]
}>()

const { t } = useI18n()
const { nestedOpen } = useNestedModalGuard()

const localError = ref('')
const loadConfirmOpen = ref(false)

interface EditorExposed {
  reset: () => void
  snapshot: () => ProxyAutoConfig
  restoreDefaultHttpRules: () => void
}

const editorRef = ref<EditorExposed | null>(null)

watch(
  () => props.visible,
  visible => {
    if (!visible) return
    localError.value = ''
    void nextTick(() => editorRef.value?.reset())
  }
)

const handleVisibleChange = (visible: boolean) => {
  if (!visible) emit('close')
}

const save = () => {
  const snapshot = editorRef.value?.snapshot()
  if (!snapshot) return
  emit('save', snapshot)
}

const restoreDefaults = () => {
  editorRef.value?.restoreDefaultHttpRules()
  toast.success(t('proxyAuto.gear.restored'))
}

const confirmLoad = () => {
  loadConfirmOpen.value = true
}

const loadSettings = async () => {
  try {
    const path = await ipcApiService.openFileDialog([
      { name: 'YAML', extensions: ['yaml', 'yml'] }
    ])
    if (!path) return
    const raw = await ipcApiService.proxyAutoLoadFile(path)
    const loaded = normalizeProxyAutoConfig(raw)
    editorRef.value?.reset()
    emit('save', loaded)
    toast.success(t('proxyAuto.gear.loaded'))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    toast.error(t('proxyAuto.gear.loadFailed', { message }))
  }
}

const exportSettings = async () => {
  try {
    const snapshot = editorRef.value?.snapshot()
    if (!snapshot) return
    const path = await ipcApiService.chooseSavePath('proxy-auto.yaml', [
      { name: 'YAML', extensions: ['yaml', 'yml'] }
    ])
    if (!path) return
    await ipcApiService.proxyAutoSaveFile(path, snapshot)
    toast.success(t('proxyAuto.gear.saved'))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    toast.error(t('proxyAuto.gear.saveFailed', { message }))
  }
}
</script>

<style scoped>
.proxy-auto-modal {
  @apply flex flex-col h-full min-h-0 px-4 pb-4;
}
.modal-desc {
  @apply text-xs text-gray-500 py-2 shrink-0;
}
.footer-error {
  @apply mr-auto text-xs text-red-600 break-all;
}
.footer-btn {
  @apply px-3 py-1.5 rounded border border-gray-300 text-xs text-gray-600 bg-white hover:bg-gray-50;
}
.footer-btn.primary {
  @apply bg-blue-600 border-blue-600 text-on-accent hover:bg-blue-700;
}
.footer-btn:disabled {
  @apply opacity-50 cursor-not-allowed;
}
</style>
