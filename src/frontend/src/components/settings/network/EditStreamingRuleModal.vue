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
        <GCheckbox v-model="draft.enabled" :label="t('settings.network.http.streamingModal.enable')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.http.streamingModal.prefix') }}</label>
        <GInput v-model="draft.prefix" size="sm" :placeholder="t('settings.network.http.streamingModal.prefixPlaceholder')" />
      </div>
      <div class="field">
        <GCheckbox v-model="draft.includeSubdomains" :label="t('settings.network.http.streamingModal.includeSubdomains')" />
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
import type { StreamingRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: StreamingRule }>()
const emit = defineEmits<{ 'update:visible': [value: boolean]; confirm: [rule: StreamingRule] }>()

const { t } = useI18n()
const title = computed(() =>
  props.initial.prefix
    ? t('settings.network.http.streamingModal.titleEdit')
    : t('settings.network.http.streamingModal.titleAdd')
)
const draft = reactive<StreamingRule>(clone(props.initial))

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: StreamingRule): StreamingRule {
  return JSON.parse(JSON.stringify(source)) as StreamingRule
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
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
