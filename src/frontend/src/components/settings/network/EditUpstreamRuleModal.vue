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
        <label class="field-label">目标主机（支持 * 与 ? 通配；* 匹配全部流量）</label>
        <GInput v-model="draft.destinationHost" size="sm" placeholder="如 *.example.com 或 *" />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">代理主机（留空 = 该目标直连）</label>
          <GInput v-model="draft.proxyHost" size="sm" placeholder="如 proxy.corp.local" />
        </div>
        <div class="field">
          <label class="field-label">代理端口</label>
          <GNumberInput
            v-model="draft.proxyPort"
            :min="0"
            :max="65535"
            size="small"
            placeholder="0"
          />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">认证类型</label>
          <GSelect v-model="draft.authType" size="small" :options="authSelectOptions" />
        </div>
        <div class="field">
          <label class="field-label">用户名</label>
          <GInput v-model="draft.username" size="sm" :disabled="draft.authType === 'none'" />
        </div>
      </div>
      <div class="field">
        <label class="field-label">密码</label>
        <GInput
          v-model="draft.password"
          size="sm"
          type="password"
          :disabled="draft.authType === 'none'"
        />
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">域（仅 NTLM）</label>
          <GInput v-model="draft.domain" size="sm" :disabled="!isNtlm" />
        </div>
        <div class="field">
          <label class="field-label">域主机名（仅 NTLM）</label>
          <GInput v-model="draft.domainHostname" size="sm" :disabled="!isNtlm" />
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label class="field-label">SPNEGO 编码（仅 NTLM）</label>
          <GSelect
            v-model="draft.spnegoEncoding"
            size="small"
            :options="spnegoSelectOptions"
            :disabled="!isNtlm"
          />
        </div>
        <div class="field">
          <label class="field-label">Negotiate 方案（仅 NTLM）</label>
          <GSelect
            v-model="draft.negotiateAuthScheme"
            size="small"
            :options="negotiateSelectOptions"
            :disabled="!isNtlm"
          />
        </div>
      </div>
      <div class="field">
        <label class="field-label">描述</label>
        <GInput v-model="draft.description" size="sm" placeholder="备注说明（可留空）" />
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
import GNumberInput from '@/components/ui/basic/GNumberInput.vue'
import GSelect from '@/components/ui/basic/GSelect.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import {
  NEGOTIATE_SCHEME_OPTIONS,
  PROXY_AUTH_TYPE_OPTIONS,
  SPNEGO_ENCODING_OPTIONS
} from './authLabels'
import type { UpstreamProxyRule } from '@/services/api/networkTypes'

const props = defineProps<{ visible: boolean; initial: UpstreamProxyRule }>()
const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: [rule: UpstreamProxyRule]
}>()

const title = computed(() =>
  props.initial.proxyHost || props.initial.description
    ? '编辑上游代理规则'
    : '添加上游代理规则'
)
const authSelectOptions = PROXY_AUTH_TYPE_OPTIONS.map((option) => ({ ...option }))
const spnegoSelectOptions = SPNEGO_ENCODING_OPTIONS.map((option) => ({ ...option }))
const negotiateSelectOptions = NEGOTIATE_SCHEME_OPTIONS.map((option) => ({ ...option }))
const isNtlm = computed(
  () => draft.authType === 'ntlmV1' || draft.authType === 'ntlmV2'
)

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
