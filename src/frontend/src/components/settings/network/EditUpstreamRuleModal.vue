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
        <GCheckbox v-model="draft.enabled" :label="t('settings.network.conn.upstreamModal.enable')" />
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.upstreamModal.destHost') }}</label>
        <GInput v-model="draft.destinationHost" size="sm" :placeholder="t('settings.network.conn.upstreamModal.destHostPlaceholder')" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.proxyHost') }}</label>
          <GInput v-model="draft.proxyHost" size="sm" :placeholder="t('settings.network.conn.upstreamModal.proxyHostPlaceholder')" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.proxyPort') }}</label>
          <GNumberInput v-model="draft.proxyPort" :min="0" :max="65535" size="small" placeholder="0" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.authType') }}</label>
          <GSelect v-model="draft.authType" size="small" :options="authSelectOptions" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.username') }}</label>
          <GInput v-model="draft.username" size="sm" :disabled="draft.authType === 'none'" />
        </div>
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.upstreamModal.password') }}</label>
        <GInput v-model="draft.password" size="sm" type="password" :disabled="draft.authType === 'none'" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.domain') }}</label>
          <GInput v-model="draft.domain" size="sm" :disabled="!isNtlm" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.domainHostname') }}</label>
          <GInput v-model="draft.domainHostname" size="sm" :disabled="!isNtlm" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.spnego') }}</label>
          <GSelect v-model="draft.spnegoEncoding" size="small" :options="spnegoSelectOptions" :disabled="!isNtlm" />
        </div>
        <div class="field">
          <label class="field-label">{{ t('settings.network.conn.upstreamModal.negotiate') }}</label>
          <GSelect v-model="draft.negotiateAuthScheme" size="small" :options="negotiateSelectOptions" :disabled="!isNtlm" />
        </div>
      </div>
      <div class="field">
        <label class="field-label">{{ t('settings.network.conn.upstreamModal.description') }}</label>
        <GInput v-model="draft.description" size="sm" :placeholder="t('settings.network.conn.upstreamModal.descriptionPlaceholder')" />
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
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { negotiateSchemeOptions, proxyAuthTypeOptions, spnegoEncodingOptions } from './authLabels'
import type { UpstreamProxyRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: UpstreamProxyRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: UpstreamProxyRule]
}>()

const { t } = useI18n()
const title = computed(() =>
  props.initial.proxyHost || props.initial.description
    ? t('settings.network.conn.upstreamModal.titleEdit')
    : t('settings.network.conn.upstreamModal.titleAdd')
)
const authSelectOptions = computed(() => proxyAuthTypeOptions(t))
const spnegoSelectOptions = computed(() => spnegoEncodingOptions(t))
const negotiateSelectOptions = computed(() => negotiateSchemeOptions(t))
const isNtlm = computed(() => draft.authType === 'ntlmV1' || draft.authType === 'ntlmV2')

const draft = reactive<UpstreamProxyRule>(clone(props.initial))

watch(
  () => props.visible,
  (visible) => {
    if (visible) Object.assign(draft, clone(props.initial))
  }
)

function clone(source: UpstreamProxyRule): UpstreamProxyRule {
  return JSON.parse(JSON.stringify(source)) as UpstreamProxyRule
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
