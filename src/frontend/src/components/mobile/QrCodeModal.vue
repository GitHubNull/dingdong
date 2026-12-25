<template>
  <GModal
    :model-value="modelValue"
    :title="t('mobile.qr.title')"
    :width="600"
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

        <div class="qr-modal__tabs" role="tablist" :aria-label="t('mobile.qr.tabsLabel')">
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'qr'"
            :class="['qr-modal__tab', mode === 'qr' && 'qr-modal__tab--active']"
            @click="mode = 'qr'"
          >
            {{ t('mobile.qr.tabQr') }}
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'pair'"
            :class="['qr-modal__tab', mode === 'pair' && 'qr-modal__tab--active']"
            @click="mode = 'pair'"
          >
            {{ t('mobile.qr.tabPair') }}
          </button>
        </div>

        <template v-if="mode === 'qr'">
          <div v-if="qrImage" class="qr-modal__grid">
            <div class="qr-modal__qr-col">
              <div class="qr-modal__canvas">
                <img :src="qrImage" :alt="t('mobile.qr.qrAlt')" class="qr-modal__image" />
              </div>
              <p class="qr-modal__scan-hint">
                <DdMobileQr size="13" aria-hidden="true" />
                {{ t('mobile.qr.scanHint') }}
              </p>
            </div>
            <div class="qr-modal__side">
              <QrIdentityBar :payload="payload" :busy="regenerating" @regenerate="regenerate" />
              <QrDetails
                v-if="qrUrl"
                v-model:selected-ip="selectedIp"
                :payload="payload"
                :qr-url="qrUrl"
              />
            </div>
          </div>

          <template v-else>
            <QrIdentityBar :payload="payload" :busy="regenerating" @regenerate="regenerate" />
            <div class="qr-modal__state">
              {{ t('mobile.qr.noLan1') }}
              {{ t('mobile.qr.noLan2') }}
            </div>
          </template>
        </template>

        <QrPairingPanel v-else />
      </template>

      <QrAdbPanel v-if="adbResult" :result="adbResult" />
    </div>

    <Teleport to="body">
      <div ref="exportHost" class="qr-modal__export-host" aria-hidden="true">
        <QrExportCard
          v-if="payload && qrUrl"
          :payload="payload"
          :qr-url="qrUrl"
          :selected-ip="selectedIp"
        />
      </div>
    </Teleport>

    <template #footer>
      <button type="button" class="qr-modal__btn" :disabled="adbRunning" @click="adbInstall">
        {{ adbRunning ? t('mobile.qr.adbInstalling') : t('mobile.qr.adbInstall') }}
      </button>
      <button
        v-if="mode === 'qr'"
        type="button"
        class="qr-modal__btn"
        :disabled="!qrUrl || exporting || regenerating"
        @click="exportImage"
      >
        {{ exporting ? t('mobile.qr.exporting') : t('mobile.qr.exportQr') }}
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
import { DdMobileQr } from '@/components/ui/icon/ddCompatIcons'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import QrIdentityBar from './QrIdentityBar.vue'
import QrDetails from './QrDetails.vue'
import QrAdbPanel from './QrAdbPanel.vue'
import QrExportCard from './QrExportCard.vue'
import QrPairingPanel from './QrPairingPanel.vue'
import { toast } from '@/composables/useToast'
import { useQrExport } from '@/composables/useQrExport'
import { ipcApiService } from '@/services/api'
import { proxyStore } from '@/stores/proxy'
import type { AdbInstallResult, ProxyQrPayload } from '@/services/api/mobileTypes'

const { t } = useI18n()

const KEEPALIVE_MS = 20_000

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const loading = ref(false)
const mode = ref<'qr' | 'pair'>('qr')
const errorText = ref<string | null>(null)
const payload = ref<ProxyQrPayload | null>(null)
const selectedIp = ref<string | null>(null)
const qrImage = ref<string | null>(null)
const regenerating = ref(false)
const exportHost = ref<HTMLElement | null>(null)
const { exporting, exportQr } = useQrExport()
let keepaliveTimer: ReturnType<typeof setInterval> | null = null

const qrUrl = computed(() => {
  const data = payload.value
  if (!data || data.port === 0) return null
  const ip = selectedIp.value
  if (!ip) return data.url
  const link = data.links.find((item) => item.ip === ip)
  if (link) return link.url
  return data.links.length === 0 ? data.url : null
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
    mode.value = 'qr'
    void refresh()
    void proxyStore.refreshFirewall()
    keepaliveTimer = setInterval(() => void refresh(), KEEPALIVE_MS)
  } else {
    mode.value = 'qr'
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

function applyPayload(next: ProxyQrPayload) {
  payload.value = next
  if (!selectedIp.value || !next.ips.includes(selectedIp.value)) {
    selectedIp.value = next.ips[0] ?? null
  }
}

async function refresh() {
  // 20s keepalive 刷新只静默更新数据；若切回 loading 态会卸载配对面板，
  // 导致配对会话被重建、6 位码自动轮换。
  if (!payload.value) loading.value = true
  try {
    applyPayload(await ipcApiService.getProxyQrPayload())
    errorText.value = null
  } catch (error) {
    errorText.value = error instanceof Error ? error.message : String(error)
  } finally {
    loading.value = false
  }
}

async function regenerate(style?: string) {
  if (regenerating.value) return
  regenerating.value = true
  try {
    applyPayload(await ipcApiService.regenerateMobileNickname(style))
    errorText.value = null
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
  } finally {
    regenerating.value = false
  }
}

async function exportImage() {
  // WebKitGTK 会把 position:fixed 离屏宿主的 foreignObject 栅格化为空白，须捕获内部静态卡片
  const card = exportHost.value?.querySelector<HTMLElement>('.export-card') ?? null
  await exportQr(card, payload.value?.nickname ?? '', selectedIp.value)
}

async function startProxy() {
  try {
    await proxyStore.toggle()
    await refresh()
  } catch (error) {
    toast.error(error instanceof Error ? error.message : String(error))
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

.qr-modal__tabs {
  @apply flex gap-1 rounded-lg bg-gray-100 p-1 text-sm;
}

.qr-modal__tab {
  @apply flex-1 rounded-md px-3 py-1.5 text-gray-600 transition-colors hover:text-gray-800;
}

.qr-modal__tab--active {
  @apply bg-white font-semibold text-emerald-700 shadow-sm;
}

.qr-modal__warning {
  @apply text-xs leading-5 text-amber-600;
}

.qr-modal__error {
  @apply text-xs leading-5 text-red-600;
}

.qr-modal__grid {
  @apply flex items-start gap-4;
}

.qr-modal__qr-col {
  @apply flex w-[232px] shrink-0 flex-col gap-2;
}

.qr-modal__side {
  @apply flex min-w-0 flex-1 flex-col gap-3;
}

.qr-modal__state {
  @apply rounded border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500;
}

.qr-modal__canvas {
  @apply flex items-center justify-center rounded-xl border border-gray-200 bg-white p-3 shadow-sm;
}

.qr-modal__image {
  @apply h-52 w-52;
}

.qr-modal__scan-hint {
  @apply flex items-center justify-center gap-1 text-[11px] text-gray-400;
}

.qr-modal__link {
  @apply text-emerald-600 underline hover:text-emerald-700;
}

.qr-modal__export-host {
  position: fixed;
  left: -10000px;
  top: 0;
  width: 420px;
  pointer-events: none;
}

.qr-modal__btn {
  @apply px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700 whitespace-nowrap
         hover:bg-gray-50 disabled:opacity-60;
}

.qr-modal__btn--primary {
  @apply bg-emerald-600 border-emerald-600 text-on-accent hover:bg-emerald-700;
}
</style>
