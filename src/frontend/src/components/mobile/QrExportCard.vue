<template>
  <div class="export-card">
    <div class="export-card__brand">
      <svg class="export-card__bell" viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <linearGradient id="qr-export-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#E8C97A" />
            <stop offset="1" stop-color="#C9A45C" />
          </linearGradient>
        </defs>
        <path
          d="M12 3a6 6 0 0 0-6 6v3.6l-1.7 2.9A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.5L18 12.6V9a6 6 0 0 0-6-6Z"
          fill="url(#qr-export-gold)"
        />
        <path
          d="M9.6 18.6a2.4 2.4 0 0 0 4.8 0"
          stroke="url(#qr-export-gold)"
          stroke-width="1.8"
          stroke-linecap="round"
          fill="none"
        />
      </svg>
      <span class="export-card__logo">叮咚 DINGDONG</span>
    </div>

    <p class="export-card__name">{{ displayName }}</p>
    <p class="export-card__meta">{{ hostname }} · {{ endpoint }}</p>

    <div class="export-card__qr">
      <div v-if="qrSvg" class="export-card__qr-svg" v-html="qrSvg" />
    </div>

    <p v-if="fpShort" class="export-card__fp">CA · {{ fpShort }}</p>
    <p class="export-card__footer">{{ t('mobile.qr.exportCardFooter') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import QRCode from 'qrcode'
import type { ProxyQrPayload } from '@/services/api/mobileTypes'

const { t } = useI18n()

const props = defineProps<{
  payload: ProxyQrPayload
  qrUrl: string
  selectedIp: string | null
}>()

const qrSvg = ref<string | null>(null)

const displayName = computed(() => props.payload.nickname || props.payload.hostname || 'Dingdong')
const hostname = computed(() => props.payload.hostname || 'Dingdong')
const endpoint = computed(() => {
  const ip = props.selectedIp ?? props.payload.ips[0] ?? ''
  return ip ? `${ip}:${props.payload.port}` : `:${props.payload.port}`
})
const fpShort = computed(() => {
  const raw = props.payload.fp.replace(/:/g, '').slice(0, 8)
  return raw.replace(/(..)(?=.)/g, '$1:')
})

watch(
  () => props.qrUrl,
  async (url) => {
    if (!url) {
      qrSvg.value = null
      return
    }
    try {
      // WebKitGTK 的 foreignObject 不绘制 512px 位图，二维码改用矢量 SVG
      qrSvg.value = await QRCode.toString(url, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: 'H',
        color: { dark: '#0B0E13', light: '#FFFFFF' }
      })
    } catch {
      qrSvg.value = null
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.export-card {
  @apply flex w-[420px] flex-col items-center gap-4 rounded-3xl px-9 py-8 text-center;
  background: linear-gradient(160deg, #10151e 0%, #0b0e13 60%, #090b0f 100%);
  border: 1px solid rgba(201, 164, 92, 0.55);
  box-shadow: inset 0 1px 0 rgba(232, 201, 122, 0.18);
}

.export-card__brand {
  @apply flex items-center gap-2;
}

.export-card__bell {
  @apply h-6 w-6;
}

.export-card__logo {
  @apply text-[11px] font-semibold tracking-[0.32em] text-[#C9A45C];
}

.export-card__name {
  @apply max-w-full truncate text-[30px] font-bold leading-tight text-[#E8C97A];
}

.export-card__meta {
  @apply max-w-full truncate font-mono text-xs text-[#9AA3AF];
}

.export-card__qr {
  @apply mt-1 rounded-2xl bg-white p-4;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(201, 164, 92, 0.35);
}

.export-card__qr-svg :deep(svg) {
  @apply block h-[248px] w-[248px];
}

.export-card__fp {
  @apply font-mono text-[10px] tracking-wider text-[#9AA3AF];
}

.export-card__footer {
  @apply mt-1 text-[11px] tracking-[0.18em] text-[#C9A45C];
}
</style>
