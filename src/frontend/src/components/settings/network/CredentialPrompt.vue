<template>
  <GModal
    :model-value="visible"
    :title="t('settings.network.cred.title')"
    size="small"
    :closable="false"
    :mask-closable="false"
    :close-on-escape="false"
  >
    <div v-if="current" class="prompt-body">
      <p class="prompt-hint">
        {{ t('settings.network.cred.hint', {
          host: current.host,
          authType: current.authType,
          realm: current.realm,
          seconds: secondsLeft
        }) }}
      </p>
      <div class="field">
        <label class="field-label">{{ t('settings.network.cred.username') }}</label>
        <GInput v-model="form.username" size="sm" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.cred.password') }}</label>
        <GInput v-model="form.password" size="sm" type="password" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.cred.domain') }}</label>
          <GInput v-model="form.domain" size="sm" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.cred.domainHostname') }}</label>
          <GInput v-model="form.domainHostname" size="sm" />
        </div>
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" :disabled="submitting" @click="cancel">
          {{ t('settings.network.cred.giveUp') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="submitting" @click="submit">
          {{ t('settings.network.cred.submit') }}
        </GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { useCredentialPrompt } from './useCredentialPrompt'

const { t } = useI18n()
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
