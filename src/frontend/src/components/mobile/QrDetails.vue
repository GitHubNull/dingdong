<template>
  <div class="qr-details">
    <label v-if="payload.ips.length > 1" class="qr-details__row">
      <span class="qr-details__label">{{ t('mobile.qr.lanAddr') }}</span>
      <select
        class="qr-details__select"
        :value="selectedIp ?? ''"
        :aria-label="t('mobile.qr.selectLan')"
        @change="onSelect"
      >
        <option v-for="ip in payload.ips" :key="ip" :value="ip">{{ ip }}</option>
      </select>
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
        <RiFileCopyLine size="14" aria-hidden="true" />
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
        <RiFileCopyLine size="14" aria-hidden="true" />
      </button>
    </div>
    <p v-if="!payload.caUrl" class="qr-details__warning">{{ t('mobile.qr.caOff') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiFileCopyLine } from '@remixicon/vue'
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

function onSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) emit('update:selectedIp', value)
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
  @apply h-7 min-w-0 flex-1 rounded border border-gray-300 px-2 font-mono text-xs
         focus:outline-none focus:ring-2 focus:ring-emerald-500;
}

.qr-details__copy {
  @apply shrink-0 rounded p-1 text-gray-500 hover:bg-emerald-50 hover:text-emerald-600;
}

.qr-details__warning {
  @apply px-3 py-2 text-xs leading-5 text-amber-600;
}
</style>
