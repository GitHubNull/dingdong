<template>
  <div class="qr-details">
    <label v-if="payload.ips.length > 1" class="qr-details__row">
      <span>{{ t('mobile.qr.lanAddr') }}</span>
      <select
        class="qr-details__select"
        :value="selectedIp ?? ''"
        :aria-label="t('mobile.qr.selectLan')"
        @change="onSelect"
      >
        <option v-for="ip in payload.ips" :key="ip" :value="ip">{{ ip }}</option>
      </select>
    </label>
    <div class="qr-details__row">
      <span>{{ t('mobile.qr.connStr') }}</span>
      <code class="qr-details__mono qr-details__url">{{ qrUrl }}</code>
    </div>
    <div class="qr-details__row">
      <span>{{ t('mobile.qr.caFp') }}</span>
      <code class="qr-details__mono">{{ payload.fp }}</code>
    </div>
    <p v-if="!payload.caUrl" class="qr-details__warning">{{ t('mobile.qr.caOff') }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ProxyQrPayload } from '@/services/api/mobileTypes'

const { t } = useI18n()

defineProps<{
  payload: ProxyQrPayload
  qrUrl: string
  selectedIp: string | null
}>()

const emit = defineEmits<{ 'update:selectedIp': [value: string] }>()

function onSelect(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) emit('update:selectedIp', value)
}
</script>

<style scoped>
.qr-details {
  @apply flex flex-col gap-2;
}

.qr-details__row {
  @apply flex items-center gap-2 text-xs text-gray-500;
}

.qr-details__row > span {
  @apply w-16 shrink-0;
}

.qr-details__mono {
  @apply break-all font-mono text-[11px] text-gray-700;
}

.qr-details__url {
  @apply select-all;
}

.qr-details__select {
  @apply h-7 rounded border border-gray-300 px-2 font-mono text-xs
         focus:outline-none focus:ring-2 focus:ring-emerald-500;
}

.qr-details__warning {
  @apply text-xs leading-5 text-amber-600;
}
</style>
