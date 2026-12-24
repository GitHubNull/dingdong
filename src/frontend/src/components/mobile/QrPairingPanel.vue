<template>
  <div class="qr-pair">
    <p class="qr-pair__hint">{{ t('mobile.qr.pairHint') }}</p>

    <p v-if="errorText" class="qr-pair__error" role="alert">{{ errorText }}</p>

    <div v-if="starting && !status" class="qr-pair__state">{{ t('mobile.qr.loading') }}</div>

    <div v-else-if="status" class="qr-pair__card">
      <template v-if="status.state === 'advertising'">
        <div class="qr-pair__head">
          <span class="qr-pair__label">{{ t('mobile.qr.pairCodeLabel') }}</span>
          <span class="qr-pair__timer">{{ countdownText }}</span>
        </div>
        <div class="qr-pair__code" data-testid="pairing-code" aria-live="polite">
          <span class="qr-pair__code-group">{{ codeParts[0] }}</span>
          <span class="qr-pair__code-sep">·</span>
          <span class="qr-pair__code-group">{{ codeParts[1] }}</span>
        </div>
        <p class="qr-pair__status">{{ t('mobile.qr.pairAdvertising') }}</p>
        <p class="qr-pair__meta">
          {{
            t('mobile.qr.pairMeta', {
              name: status.nickname || t('mobile.qr.unnamed'),
              host: status.hostname || '—',
              port: status.port
            })
          }}
        </p>
        <p class="qr-pair__attempts">
          {{ t('mobile.qr.pairAttempts', { remaining: status.remainingAttempts, total: MAX_ATTEMPTS }) }}
        </p>
        <div class="qr-pair__actions">
          <button type="button" class="qr-pair__btn" :disabled="starting" @click="start">
            {{ t('mobile.qr.pairRegenerate') }}
          </button>
        </div>
      </template>

      <template v-else-if="status.state === 'paired'">
        <div class="qr-pair__success">
          <DdCheckCircle size="22" aria-hidden="true" />
          <span>{{ t('mobile.qr.pairPaired', { device: status.pairedDevice || t('mobile.qr.unnamed') }) }}</span>
        </div>
        <p class="qr-pair__meta">{{ t('mobile.qr.pairPairedHint') }}</p>
        <div class="qr-pair__actions">
          <button type="button" class="qr-pair__btn" :disabled="starting" @click="start">
            {{ t('mobile.qr.pairRegenerate') }}
          </button>
        </div>
      </template>

      <template v-else>
        <p class="qr-pair__expired">
          {{ status.state === 'locked' ? t('mobile.qr.pairLocked') : t('mobile.qr.pairExpired') }}
        </p>
        <div class="qr-pair__actions">
          <button type="button" class="qr-pair__btn qr-pair__btn--primary" :disabled="starting" @click="start">
            {{ t('mobile.qr.pairRegenerate') }}
          </button>
        </div>
      </template>
    </div>

    <div v-else-if="!starting" class="qr-pair__state">{{ t('mobile.qr.pairIdle') }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdCheckCircle } from '@/components/ui/icon/ddCompatIcons'
import { ipcApiService } from '@/services/api'
import type { MobilePairingInfo, MobilePairingStatus } from '@/services/api/mobileTypes'

const MAX_ATTEMPTS = 5
const POLL_MS = 1000

const { t } = useI18n()

const starting = ref(false)
const errorText = ref<string | null>(null)
const status = ref<MobilePairingStatus | null>(null)
let pollTimer: ReturnType<typeof setInterval> | null = null
let disposed = false

const codeParts = computed<[string, string]>(() => {
  const code = status.value?.code ?? ''
  if (code.length !== 6) return ['---', '---']
  return [code.slice(0, 3), code.slice(3)]
})

const countdownText = computed(() => {
  const total = Math.max(0, status.value?.remainingSec ?? 0)
  const mm = Math.floor(total / 60)
  const ss = total % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
})

function applyInfo(info: MobilePairingInfo) {
  status.value = {
    state: 'advertising',
    active: true,
    code: info.code,
    port: info.port,
    expiresAt: info.expiresAt,
    remainingSec: info.ttlSec,
    remainingAttempts: MAX_ATTEMPTS,
    failures: 0,
    pairedDevice: null,
    pairedAt: null,
    hostname: info.hostname,
    nickname: info.nickname,
    proxyPort: 0
  }
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(() => void refreshStatus(), POLL_MS)
}

async function refreshStatus() {
  if (disposed) return
  try {
    status.value = await ipcApiService.getMobilePairingStatus()
    errorText.value = null
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  }
}

async function start() {
  if (starting.value) return
  starting.value = true
  errorText.value = null
  try {
    const info = await ipcApiService.startMobilePairing()
    if (disposed) {
      void ipcApiService.stopMobilePairing().catch(() => {})
      return
    }
    applyInfo(info)
    startPolling()
    await refreshStatus()
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    starting.value = false
  }
}

function stop() {
  disposed = true
  stopPolling()
  status.value = null
  void ipcApiService.stopMobilePairing().catch(() => {})
}

onMounted(() => {
  void start()
})

onUnmounted(stop)
</script>

<style scoped>
.qr-pair {
  @apply flex flex-col gap-3;
}

.qr-pair__hint {
  @apply text-xs leading-5 text-gray-500;
}

.qr-pair__error {
  @apply text-xs leading-5 text-red-600;
}

.qr-pair__state {
  @apply rounded border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500;
}

.qr-pair__card {
  @apply flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4;
}

.qr-pair__head {
  @apply flex items-center justify-between;
}

.qr-pair__label {
  @apply text-xs font-medium text-gray-500;
}

.qr-pair__timer {
  @apply font-mono text-xs font-semibold text-emerald-700;
}

.qr-pair__code {
  @apply flex select-all items-center justify-center gap-3 py-2 font-mono text-4xl font-bold text-gray-900;
}

.qr-pair__code-group {
  @apply rounded-lg border border-emerald-200 bg-white px-3 py-1.5 tracking-[0.18em] shadow-sm;
}

.qr-pair__code-sep {
  @apply text-2xl text-gray-300;
}

.qr-pair__status {
  @apply text-center text-xs text-gray-600;
}

.qr-pair__meta {
  @apply break-all text-center text-[11px] leading-5 text-gray-500;
}

.qr-pair__attempts {
  @apply text-center text-[11px] text-gray-400;
}

.qr-pair__actions {
  @apply flex justify-center pt-1;
}

.qr-pair__btn {
  @apply whitespace-nowrap rounded border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60;
}

.qr-pair__btn--primary {
  @apply border-emerald-600 bg-emerald-600 text-on-accent hover:bg-emerald-700;
}

.qr-pair__success {
  @apply flex items-center justify-center gap-2 text-base font-semibold text-emerald-700;
}

.qr-pair__expired {
  @apply text-center text-sm text-amber-600;
}
</style>
