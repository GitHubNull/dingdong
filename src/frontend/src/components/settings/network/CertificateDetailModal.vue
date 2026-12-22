<template>
  <GModal
    :model-value="visible"
    :title="t('settings.network.tls.certDetail.title')"
    size="large"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div v-if="detail" class="detail-body">
      <div class="detail-grid">
        <span class="detail-label">{{ t('settings.network.tls.certDetail.host') }}</span>
        <span>{{ detail.summary.host }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.name') }}</span>
        <span>{{ detail.summary.name }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.issuer') }}</span>
        <span>{{ detail.summary.issuer }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.serial') }}</span>
        <span class="break-all">{{ detail.serial }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.validity') }}</span>
        <span>{{ detail.validFrom }} ~ {{ detail.validTo }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.keyAlgorithm') }}</span>
        <span>{{ detail.keyAlgorithm }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.sans') }}</span>
        <span class="break-all">{{ detail.sans.length ? detail.sans.join(' / ') : '—' }}</span>
        <span class="detail-label">{{ t('settings.network.tls.certDetail.firstSeen') }}</span>
        <span>{{ detail.summary.firstSeen }}</span>
      </div>
      <div v-for="(pem, index) in detail.chainPems" :key="index" class="chain-block">
        <div class="chain-header">
          <span>{{ t('settings.network.tls.certDetail.chainItem', { index: index + 1 }) }}</span>
          <GButton size="sm" @click="copy(pem)">{{ t('settings.network.common.copyPem') }}</GButton>
        </div>
        <pre class="pem-block">{{ pem }}</pre>
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" @click="emitClose">{{ t('settings.network.common.close') }}</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import type { SeenCertDetail } from '@/services/api/networkTypes'

defineProps<{ visible: boolean; detail: SeenCertDetail | null }>()
const emit = defineEmits<{ 'update:visible': [value: boolean]; closed: [] }>()

const { t } = useI18n()

async function copy(pem: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(pem)
    toast.success(t('settings.network.common.promptCopyOk'))
  } catch (error) {
    toast.error(t('settings.network.common.promptCopyFailed', {
      message: error instanceof Error ? error.message : String(error)
    }))
  }
}

function emitClose(): void {
  emit('update:visible', false)
  emit('closed')
}
</script>

<style scoped>
.detail-body {
  @apply flex flex-col gap-3 py-1;
}
.detail-grid {
  @apply grid grid-cols-[6rem_1fr] gap-x-3 gap-y-1.5 text-xs text-gray-700;
}
.detail-label {
  @apply font-medium text-gray-500;
}
.break-all {
  overflow-wrap: break-word;
  word-break: break-all;
}
.chain-block {
  @apply border border-gray-200 rounded;
}
.chain-header {
  @apply flex items-center justify-between px-2 py-1 border-b border-gray-100 text-xs text-gray-600;
}
.pem-block {
  @apply max-h-56 overflow-auto p-2 text-[11px] leading-snug text-gray-600 bg-gray-50;
}
.modal-footer {
  @apply flex justify-end gap-2;
}
</style>
