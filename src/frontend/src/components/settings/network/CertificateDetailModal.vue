<template>
  <GModal
    :model-value="visible"
    title="服务器证书详情"
    size="large"
    :closable="true"
    @update:model-value="emitClose"
    @close="emitClose"
  >
    <div v-if="detail" class="detail-body">
      <div class="detail-grid">
        <span class="detail-label">Host</span><span>{{ detail.summary.host }}</span>
        <span class="detail-label">名称</span><span>{{ detail.summary.name }}</span>
        <span class="detail-label">颁发者</span><span>{{ detail.summary.issuer }}</span>
        <span class="detail-label">序列号</span><span class="break-all">{{ detail.serial }}</span>
        <span class="detail-label">有效期</span>
        <span>{{ detail.validFrom }} ~ {{ detail.validTo }}</span>
        <span class="detail-label">公钥算法</span><span>{{ detail.keyAlgorithm }}</span>
        <span class="detail-label">SAN</span>
        <span class="break-all">{{ detail.sans.length ? detail.sans.join('、') : '—' }}</span>
        <span class="detail-label">首次出现</span><span>{{ detail.summary.firstSeen }}</span>
      </div>
      <div v-for="(pem, index) in detail.chainPems" :key="index" class="chain-block">
        <div class="chain-header">
          <span>证书链 #{{ index + 1 }}</span>
          <GButton size="sm" @click="copy(pem)">复制 PEM</GButton>
        </div>
        <pre class="pem-block">{{ pem }}</pre>
      </div>
    </div>
    <template #footer>
      <div class="modal-footer">
        <GButton size="sm" @click="emitClose">关闭</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import GButton from '@/components/ui/basic/GButton.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import type { SeenCertDetail } from '@/services/api/networkTypes'

defineProps<{ visible: boolean; detail: SeenCertDetail | null }>()
const emit = defineEmits<{ 'update:visible': [value: boolean]; closed: [] }>()

async function copy(pem: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(pem)
    toast.success('已复制证书 PEM')
  } catch (error) {
    toast.error(`复制失败：${error instanceof Error ? error.message : String(error)}`)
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
