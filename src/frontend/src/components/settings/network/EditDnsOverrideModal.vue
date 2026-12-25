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
        <GCheckbox v-model="draft.enabled" :label="t('settings.network.dns.overrideModal.enable')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.dns.overrideModal.hostname') }}</label>
        <GInput v-model="draft.hostname" size="sm" :placeholder="t('settings.network.dns.overrideModal.hostnamePlaceholder')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.dns.overrideModal.ipAddress') }}</label>
        <GInput v-model="draft.ipAddress" size="sm" :placeholder="t('settings.network.dns.overrideModal.ipPlaceholder')" />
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
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import type { DnsOverrideRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: DnsOverrideRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: DnsOverrideRule]
}>()

const { t } = useI18n()
const title = computed(() =>
  props.initial.hostname
    ? t('settings.network.dns.overrideModal.titleEdit')
    : t('settings.network.dns.overrideModal.titleAdd')
)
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
