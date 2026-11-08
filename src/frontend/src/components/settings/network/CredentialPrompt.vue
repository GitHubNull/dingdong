<template>
  <GModal
    :model-value="visible"
    title="平台认证凭据"
    size="small"
    :closable="false"
    :mask-closable="false"
    :close-on-escape="false"
  >
    <div v-if="current" class="prompt-body">
      <p class="prompt-hint">
        目标 <span class="font-medium">{{ current.host }}</span> 要求认证（{{ current.authType }}，realm
        “{{ current.realm }}”）。请输入凭据后重试；{{ secondsLeft }} 秒内无应答将放弃本次认证。
      </p>
      <div class="field">
        <label class="field-label">用户名</label>
        <GInput v-model="form.username" size="sm" />
      </div>
      <div class="field">
        <label class="field-label">密码</label>
        <GInput v-model="form.password" size="sm" type="password" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">域（可留空）</label>
          <GInput v-model="form.domain" size="sm" />
        </div>
        <div class="field">
          <label class="field-label">域主机名（可留空）</label>
          <GInput v-model="form.domainHostname" size="sm" />
        </div>
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" :disabled="submitting" @click="cancel">放弃</GButton>
        <GButton size="sm" variant="primary" :loading="submitting" @click="submit">
          提交并重试
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import { useCredentialPrompt } from './useCredentialPrompt'

const { visible, current, remainingMs, submitting, form, submit, cancel } = useCredentialPrompt()
const secondsLeft = computed(() => Math.ceil(remainingMs.value / 1000))
</script>

<style scoped>
.prompt-body {
  @apply flex flex-col gap-3 py-1;
}
.prompt-hint {
  @apply text-xs text-gray-600 leading-relaxed;
}
.field {
  @apply flex flex-col gap-1;
}
.field-label {
  @apply text-xs font-medium text-gray-700;
}
.grid-2 {
  @apply grid grid-cols-2 gap-2.5;
}
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
