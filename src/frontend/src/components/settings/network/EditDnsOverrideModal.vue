<template>
  <GModal
    :model-value="visible"
    :title="initial.hostname ? '编辑主机名解析覆盖' : '添加主机名解析覆盖'"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div class="form-body">
      <div class="field">
        <GCheckbox v-model="draft.enabled" label="启用该规则" />
      </div>
      <div class="field">
        <label class="field-label">主机名（不支持通配符）</label>
        <GInput v-model="draft.hostname" size="sm" placeholder="如 api.example.com" />
      </div>
      <div class="field">
        <label class="field-label">IP 地址（IPv4 或 IPv6）</label>
        <GInput v-model="draft.ipAddress" size="sm" placeholder="如 192.168.1.10" />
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
import { reactive, watch } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GCheckbox from '@/components/ui/basic/GCheckbox.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import type { DnsOverrideRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: DnsOverrideRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: DnsOverrideRule]
}>()

const draft = reactive<DnsOverrideRule>(clone(props.initial))

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: DnsOverrideRule): DnsOverrideRule {
  return JSON.parse(JSON.stringify(source)) as DnsOverrideRule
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
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
