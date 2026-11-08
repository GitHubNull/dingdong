<template>
  <GModal
    :model-value="visible"
    :title="title"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div class="form-body">
      <div class="field">
        <GCheckbox v-model="draft.enabled" label="启用该规则" />
      </div>
      <div class="field">
        <label class="field-label">目标主机（支持 * 与 ? 通配，可带 :端口）</label>
        <GInput
          v-model="draft.destinationHost"
          size="sm"
          placeholder="如 *.example.com 或 10.0.0.5"
        />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">认证类型</label>
          <GSelect v-model="draft.authType" size="small" :options="authSelectOptions" />
        </div>
        <div class="field">
          <label class="field-label">用户名</label>
          <GInput v-model="draft.username" size="sm" />
        </div>
      </div>
      <div class="field">
        <label class="field-label">密码</label>
        <GInput v-model="draft.password" size="sm" type="password" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">域（NTLM）</label>
          <GInput v-model="draft.domain" size="sm" placeholder="如 CORP（可留空）" />
        </div>
        <div class="field">
          <label class="field-label">域主机名（NTLM）</label>
          <GInput v-model="draft.domainHostname" size="sm" placeholder="本机主机名（可留空）" />
        </div>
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
import { AUTH_TYPE_OPTIONS } from './authLabels'
import type { PlatformAuthRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: PlatformAuthRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: PlatformAuthRule]
}>()

const title = computed(() =>
  props.initial.destinationHost ? '编辑平台认证规则' : '添加平台认证规则'
)
const authSelectOptions = AUTH_TYPE_OPTIONS.map((option) => ({ ...option }))
const draft = reactive<PlatformAuthRule>(clone(props.initial))

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: PlatformAuthRule): PlatformAuthRule {
  return JSON.parse(JSON.stringify(source)) as PlatformAuthRule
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
.grid-2 {
  @apply grid grid-cols-2 gap-2.5;
}
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
