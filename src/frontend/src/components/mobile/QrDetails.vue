<template>
  <div class="qr-details">
    <label v-if="payload.ips.length > 1" class="qr-details__row">
      <span class="qr-details__label">{{ t('mobile.qr.lanAddr') }}</span>
      <GSelect
        class="qr-details__select"
        :model-value="selectedIp ?? ''"
        :options="ipOptions"
        :aria-label="t('mobile.qr.selectLan')"
        @update:model-value="onSelect"
      />
    </label>
    <div v-else class="qr-details__row">
      <span class="qr-details__label">{{ t('mobile.qr.lanAddr') }}</span>
      <code class="qr-details__value">{{ displayIp }}</code>
    </div>
    <div class="qr-details__row">
      <span class="qr-details__label">{{ t('mobile.qr.connStr') }}</span>
      <code class="qr-details__value" :title="qrUrl">{{ qrUrl }}</code>
      <button
        type="button"
        class="qr-details__copy"
        :title="t('mobile.qr.copyConnStr')"
        :aria-label="t('mobile.qr.copyConnStr')"
        @click="copyText(qrUrl, 'mobile.qr.copied')"
      >
        <DdCopy size="14" aria-hidden="true" />
      </button>
    </div>
    <div class="qr-details__row">
      <span class="qr-details__label">{{ t('mobile.qr.caFp') }}</span>
      <code class="qr-details__value" :title="payload.fp">{{ payload.fp }}</code>
      <button
        type="button"
        class="qr-details__copy"
        :title="t('mobile.qr.copyFp')"
        :aria-label="t('mobile.qr.copyFp')"
        @click="copyText(payload.fp, 'mobile.qr.fpCopied')"
      >
        <DdCopy size="14" aria-hidden="true" />
      </button>
    </div>
    <p v-if="!payload.caUrl" class="qr-details__warning">{{ t('mobile.qr.caOff') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { DdCopy } from '@/components/ui/icon/ddCompatIcons'
import { toast } from '@/composables/useToast'
import type { ProxyQrPayload } from '@/services/api/mobileTypes'

const { t } = useI18n()

const props = defineProps<{
  payload: ProxyQrPayload
  qrUrl: string
  selectedIp: string | null
}>()

const emit = defineEmits<{ 'update:selectedIp': [value: string] }>()

const displayIp = computed(() => props.selectedIp ?? props.payload.ips[0] ?? '—')
const ipOptions = computed(() => props.payload.ips.map(ip => ({ value: ip, label: ip })))

function onSelect(value: string | number) {
  const ip = String(value)
  if (ip) emit('update:selectedIp', ip)
}

async function copyText(text: string, okKey: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t(okKey))
  } catch {
    toast.error(t('mobile.qr.copyFail'))
  }
}
</script>

<style scoped>
.qr-details {
  @apply flex flex-col divide-y divide-gray-100 rounded-lg border border-gray-200;
}

.qr-details__row {
  @apply flex items-center gap-2 px-3 py-2 text-xs;
}

.qr-details__label {
  @apply w-16 shrink-0 text-gray-500;
}

.qr-details__value {
  @apply min-w-0 flex-1 select-all truncate font-mono text-[11px] text-gray-700;
}

.qr-details__select {
  @apply min-w-0 flex-1;
}

.qr-details__select :deep(.g-select) {
  @apply h-7 items-center rounded border border-gray-300 font-mono text-xs;
  padding: 0 1.5rem 0 0.5rem;
}

.qr-details__select :deep(.g-select__arrow) {
  right: 0.375rem;
}

.qr-details__copy {
  @apply shrink-0 rounded p-1 text-gray-500 hover:bg-emerald-50 hover:text-emerald-600;
}

.qr-details__warning {
  @apply px-3 py-2 text-xs leading-5 text-amber-600;
}
</style>
