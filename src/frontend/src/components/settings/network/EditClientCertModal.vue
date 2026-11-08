<template>
  <GModal
    :model-value="visible"
    title="添加客户端证书"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div class="form-body">
      <div class="field">
        <GCheckbox v-model="draft.enabled" label="启用该规则" />
      </div>
      <div class="field">
        <label class="field-label">目标主机（支持 * 与 ? 通配）</label>
        <GInput v-model="draft.destinationHost" size="sm" placeholder="如 *.internal.corp" />
      </div>
      <div class="field">
        <label class="field-label">证书类型</label>
        <GSelect v-model="draft.certType" size="small" :options="certTypeOptions" />
      </div>
      <div class="field">
        <label class="field-label">证书文件</label>
        <div class="flex items-center gap-2">
          <GInput v-model="draft.certPath" size="sm" class="flex-1" placeholder="绝对路径" />
          <GButton size="sm" @click="browse">浏览…</GButton>
        </div>
        <p class="field-hint">PKCS#12（.p12/.pfx）或 PEM（证书+私钥串联，.pem）</p>
      </div>
      <div class="field">
        <label class="field-label">密码（PKCS#12 密码，可留空）</label>
        <GInput v-model="draft.password" size="sm" type="password" />
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" @click="emitClose">取消</GButton>
        <GButton size="sm" variant="primary" @click="emitConfirm">确定</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import { CLIENT_CERT_TYPE_OPTIONS } from './authLabels'
import type { ClientCertRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: ClientCertRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: ClientCertRule]
}>()

const certTypeOptions = CLIENT_CERT_TYPE_OPTIONS.map((option) => ({ ...option }))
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
      { name: '证书文件', extensions: extensions.value }
    ])
    if (path) draft.certPath = path
  } catch (error) {
    toast.error(`选择文件失败：${error instanceof Error ? error.message : String(error)}`)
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
