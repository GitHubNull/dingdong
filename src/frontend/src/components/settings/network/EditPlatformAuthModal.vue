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
        <GCheckbox v-model="draft.enabled" :label="t('settings.network.conn.platformAuthModal.enable')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.platformAuthModal.host') }}</label>
        <GInput v-model="draft.destinationHost" size="sm" :placeholder="t('settings.network.conn.platformAuthModal.hostPlaceholder')" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.platformAuthModal.type') }}</label>
          <GSelect v-model="draft.authType" size="small" :options="authSelectOptions" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.platformAuthModal.username') }}</label>
          <GInput v-model="draft.username" size="sm" />
        </div>
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.platformAuthModal.password') }}</label>
        <GInput v-model="draft.password" size="sm" type="password" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.platformAuthModal.domain') }}</label>
          <GInput v-model="draft.domain" size="sm" :placeholder="t('settings.network.conn.platformAuthModal.domainPlaceholder')" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.platformAuthModal.domainHostname') }}</label>
          <GInput v-model="draft.domainHostname" size="sm" :placeholder="t('settings.network.conn.platformAuthModal.domainHostnamePlaceholder')" />
        </div>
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
import { authTypeOptions } from './authLabels'
import type { PlatformAuthRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: PlatformAuthRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: PlatformAuthRule]
}>()

const { t } = useI18n()
const title = computed(() =>
  props.initial.destinationHost
    ? t('settings.network.conn.platformAuthModal.titleEdit')
    : t('settings.network.conn.platformAuthModal.titleAdd')
)
const authSelectOptions = computed(() => authTypeOptions(t))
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
