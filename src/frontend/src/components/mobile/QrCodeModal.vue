<template>
  <GModal
    :model-value="modelValue"
    :title="t('mobile.qr.title')"
    :width="560"
    :closable="!loading"
    :mask-closable="true"
    close-on-escape
    @update:model-value="handleModelUpdate"
  >
    <div class="qr-modal">
      <p class="qr-modal__hint">
        {{ t('mobile.qr.intro1') }}
        {{ t('mobile.qr.intro2') }}
      </p>

      <p v-if="errorText" class="qr-modal__error" role="alert">{{ errorText }}</p>

      <div v-if="loading" class="qr-modal__state">{{ t('mobile.qr.loading') }}</div>

      <template v-else-if="payload">
        <p v-if="!payload.running" class="qr-modal__warning">
          {{ t('mobile.qr.proxyOff') }}
          <button type="button" class="qr-modal__link" @click="startProxy">{{ t('mobile.qr.startProxy') }}</button>
        </p>

        <p v-if="showFirewallWarning" class="qr-modal__warning">
          {{ t('mobile.qr.firewallWarn') }}
          <button type="button" class="qr-modal__link" @click="fixFirewall">{{ t('mobile.qr.firewallFix') }}</button>
        </p>

        <div v-if="qrImage" class="qr-modal__canvas">
          <img :src="qrImage" :alt="t('mobile.qr.qrAlt')" class="qr-modal__image" />
        </div>
        <div v-else class="qr-modal__state">
          {{ t('mobile.qr.noLan1') }}
          {{ t('mobile.qr.noLan2') }}
        </div>

        <div v-if="qrUrl" class="qr-modal__detail">
          <label v-if="payload.ips.length > 1" class="qr-modal__row">
            <span>{{ t('mobile.qr.lanAddr') }}</span>
            <select v-model="selectedIp" class="qr-modal__select" :aria-label="t('mobile.qr.selectLan')">
              <option v-for="ip in payload.ips" :key="ip" :value="ip">{{ ip }}</option>
            </select>
          </label>
          <div class="qr-modal__row">
            <span>{{ t('mobile.qr.connStr') }}</span>
            <code class="qr-modal__mono qr-modal__url">{{ qrUrl }}</code>
          </div>
          <div class="qr-modal__row">
            <span>{{ t('mobile.qr.caFp') }}</span>
            <code class="qr-modal__mono">{{ payload.fp }}</code>
          </div>
          <p v-if="!payload.caUrl" class="qr-modal__warning">
            {{ t('mobile.qr.caOff') }}
          </p>
        </div>
      </template>

      <div v-if="adbResult" class="qr-modal__adb">
        <p class="qr-modal__adb-msg" :class="adbResult.success ? 'qr-modal__adb-msg--ok' : 'qr-modal__adb-msg--err'">
          {{ adbResult.message }}
        </p>
        <p v-if="adbResult.success && !adbResult.persistent" class="qr-modal__warning">
          {{ t('mobile.qr.overlay1') }}
          {{ t('mobile.qr.overlay2') }}
        </p>
        <details v-if="adbResult.steps.length" class="qr-modal__steps">
          <summary>
            {{ t('mobile.qr.stepLog', { ok: adbResult.steps.filter((s) => s.ok).length, total: adbResult.steps.length }) }}
          </summary>
          <ul>
            <li
              v-for="(step, index) in adbResult.steps"
              :key="index"
              class="qr-modal__step"
              :class="step.ok ? 'qr-modal__step--ok' : 'qr-modal__step--err'"
            >
              <span>{{ step.ok ? '✓' : '✗' }}</span>
              <div>
                <p>{{ step.name }}</p>
                <p v-if="step.output" class="qr-modal__step-out">{{ step.output }}</p>
              </div>
            </li>
          </ul>
        </details>
      </div>
    </div>

    <template #footer>
      <button
        type="button"
        class="qr-modal__btn"
        :disabled="adbRunning"
        @click="adbInstall"
      >
        {{ adbRunning ? t('mobile.qr.adbInstalling') : t('mobile.qr.adbInstall') }}
      </button>
      <button
        type="button"
        class="qr-modal__btn"
        :disabled="!qrUrl"
        @click="copyUrl"
      >
        {{ t('mobile.qr.copyConnStr') }}
      </button>
      <button type="button" class="qr-modal__btn qr-modal__btn--primary" @click="handleClose">
        {{ t('ui.close') }}
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onUnmounted, ref, watch } from 'vue'
import QRCode from 'qrcode'
import GModal from '@/components/ui/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api'
import { proxyStore } from '@/stores/proxy'

const { t } = useI18n()
import type { AdbInstallResult, ProxyQrPayload } from '@/services/api/mobileTypes'

const KEEPALIVE_MS = 20_000

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const loading = ref(false)
const errorText = ref<string | null>(null)
const payload = ref<ProxyQrPayload | null>(null)
const selectedIp = ref<string | null>(null)
const qrImage = ref<string | null>(null)
let keepaliveTimer: ReturnType<typeof setInterval> | null = null

const qrUrl = computed(() => {
  const data = payload.value
  const ip = selectedIp.value
  if (!data || !ip || data.port === 0) return null
  const ca = data.caPort ? `&ca=http://${ip}:${data.caPort}/ca.crt` : ''
  return `dingdong-proxy://v1/connect?h=${ip}&p=${data.port}${ca}&fp=${data.fp}`
})

const showFirewallWarning = computed(() => {
  const status = proxyStore.firewall.value
  return !!status && status.supported && !status.rulePresent
})

async function fixFirewall() {
  await proxyStore.ensureFirewall(false)
}

watch(qrUrl, async (url) => {
  if (!url) {
    qrImage.value = null
    return
  }
  try {
    qrImage.value = await QRCode.toDataURL(url, { width: 208, margin: 1, errorCorrectionLevel: 'M' })
  } catch {
    qrImage.value = null
    errorText.value = t('mobile.qr.genFail')
  }
})

watch(() => props.modelValue, (open) => {
  if (open) {
    errorText.value = null
    void refresh()
    void proxyStore.refreshFirewall()
    keepaliveTimer = setInterval(() => void refresh(), KEEPALIVE_MS)
  } else {
    stopKeepalive()
  }
}, { immediate: true })

onUnmounted(stopKeepalive)

function stopKeepalive() {
  if (keepaliveTimer) {
    clearInterval(keepaliveTimer)
    keepaliveTimer = null
  }
}

async function refresh() {
  loading.value = true
  try {
    payload.value = await ipcApiService.getProxyQrPayload()
    errorText.value = null
    if (!selectedIp.value || !payload.value.ips.includes(selectedIp.value)) {
      selectedIp.value = payload.value.ips[0] ?? null
    }
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    loading.value = false
  }
}

async function startProxy() {
  try {
    await proxyStore.toggle()
    await refresh()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  }
}

async function copyUrl() {
  if (!qrUrl.value) return
  try {
    await navigator.clipboard.writeText(qrUrl.value)
    toast.success(t('mobile.qr.copied'))
  } catch {
    toast.error(t('mobile.qr.copyFail'))
  }
}

const adbRunning = ref(false)
const adbResult = ref<AdbInstallResult | null>(null)

async function adbInstall() {
  if (adbRunning.value) return
  adbRunning.value = true
  try {
    adbResult.value = await ipcApiService.mobileAdbInstallCa()
  } catch (error) {
    adbResult.value = {
      success: false,
      persistent: false,
      message: error instanceof Error ? error.message : String(error),
      steps: [],
    }
  } finally {
    adbRunning.value = false
  }
}

function handleModelUpdate(value: boolean) {
  emit('update:modelValue', value)
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.qr-modal {
  @apply flex flex-col gap-3;
}

.qr-modal__hint {
  @apply text-xs leading-5 text-gray-500;
}

.qr-modal__warning {
  @apply text-xs leading-5 text-amber-600;
}

.qr-modal__error {
  @apply text-xs leading-5 text-red-600;
}

.qr-modal__state {
  @apply rounded border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500;
}

.qr-modal__canvas {
  @apply flex justify-center;
}

.qr-modal__image {
  @apply h-52 w-52 rounded border border-gray-200;
}

.qr-modal__detail {
  @apply flex flex-col gap-2;
}

.qr-modal__row {
  @apply flex items-center gap-2 text-xs text-gray-500;
}

.qr-modal__row > span {
  @apply w-16 shrink-0;
}

.qr-modal__mono {
  @apply break-all font-mono text-[11px] text-gray-700;
}

.qr-modal__url {
  @apply select-all;
}

.qr-modal__select {
  @apply h-7 rounded border border-gray-300 px-2 font-mono text-xs
         focus:outline-none focus:ring-2 focus:ring-emerald-500;
}

.qr-modal__link {
  @apply text-emerald-600 underline hover:text-emerald-700;
}

.qr-modal__adb {
  @apply flex flex-col gap-2 rounded border border-gray-200 bg-gray-50 px-3 py-2;
}

.qr-modal__adb-msg {
  @apply text-xs leading-5;
}

.qr-modal__adb-msg--ok {
  @apply text-emerald-700;
}

.qr-modal__adb-msg--err {
  @apply text-red-600;
}

.qr-modal__steps summary {
  @apply cursor-pointer text-xs text-gray-500 hover:text-gray-700;
}

.qr-modal__steps ul {
  @apply mt-1 flex flex-col gap-1;
}

.qr-modal__step {
  @apply flex items-start gap-2 text-xs;
}

.qr-modal__step > span {
  @apply shrink-0 font-mono;
}

.qr-modal__step--ok {
  @apply text-gray-700;
}

.qr-modal__step--err {
  @apply text-red-600;
}

.qr-modal__step-out {
  @apply font-mono text-[11px] whitespace-pre-wrap break-all text-gray-500;
}

.qr-modal__step--err .qr-modal__step-out {
  @apply text-red-500;
}

.qr-modal__btn {
  @apply px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700 whitespace-nowrap
         hover:bg-gray-50 disabled:opacity-60;
}

.qr-modal__btn--primary {
  @apply bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700;
}
</style>
