<template>
  <GModal
    :model-value="visible"
    :title="t('settings.network.tls.clientCertModal.title')"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div class="form-body">
      <div class="field">
        <GCheckbox v-model="draft.enabled" :label="t('settings.network.tls.clientCertModal.enable')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.tls.clientCertModal.host') }}</label>
        <GInput v-model="draft.destinationHost" size="sm" :placeholder="t('settings.network.tls.clientCertModal.hostPlaceholder')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.tls.clientCertModal.certType') }}</label>
        <GSelect v-model="draft.certType" size="small" :options="certTypeOptions" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.tls.clientCertModal.certFile') }}</label>
        <div class="flex items-center gap-2">
          <GInput v-model="draft.certPath" size="sm" class="flex-1" :placeholder="t('settings.network.tls.clientCertModal.pathPlaceholder')" />
          <GButton size="sm" @click="browse">{{ t('settings.network.common.browse') }}</GButton>
        </div>
        <p class="field-hint">{{ t('settings.network.tls.clientCertModal.fileHint') }}</p>
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.tls.clientCertModal.password') }}</label>
        <GInput v-model="draft.password" size="sm" type="password" />
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" @click="emitClose">{{ t('settings.network.common.cancel') }}</GButton>
        <GButton size="sm" variant="primary" @click="emitConfirm">{{ t('settings.network.common.confirm') }}</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import { clientCertTypeOptions } from './authLabels'
import type { ClientCertRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: ClientCertRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: ClientCertRule]
}>()

const { t } = useI18n()
const certTypeOptions = computed(() => clientCertTypeOptions(t))
const draft = reactive<ClientCertRule>(clone(props.initial))
const extensions = computed(() =>
  draft.certType === 'pkcs12' ? ['p12', 'pfx'] : ['pem', 'crt', 'key']
)

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: ClientCertRule): ClientCertRule {
  return JSON.parse(JSON.stringify(source)) as ClientCertRule
}

async function browse(): Promise<void> {
  try {
    const path = await ipcApiService.openFileDialog([
      { name: 'certificate', extensions: extensions.value }
    ])
    if (path) draft.certPath = path
  } catch (error) {
    toast.error(t('settings.network.common.promptFilePickFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}

function emitClose(): void {
  emit('update:visible', false)
}

function emitConfirm(): void {
  emit('confirm', clone(draft))
}
</script>

<style scoped>
.form-body {
  @apply flex flex-col gap-3 py-1;
}
.field {
  @apply flex flex-col gap-1;
}
.field-label {
  @apply text-xs font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-400;
}
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
