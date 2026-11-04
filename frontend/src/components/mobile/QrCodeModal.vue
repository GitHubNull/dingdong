<template>
  <GModal
    :model-value="modelValue"
    title="移动端扫码配置"
    size="small"
    :closable="!loading"
    :mask-closable="true"
    close-on-escape
    @update:model-value="handleModelUpdate"
  >
    <div class="qr-modal">
      <p class="qr-modal__hint">
        使用叮咚移动端 App 扫码，手机将自动配置代理并引导安装根 CA。
        请确保手机与电脑处于同一局域网。
      </p>

      <p v-if="errorText" class="qr-modal__error" role="alert">{{ errorText }}</p>

      <div v-if="loading" class="qr-modal__state">加载中…</div>

      <template v-else-if="payload">
        <p v-if="!payload.running" class="qr-modal__warning">
          代理当前未启动，手机扫码后可能无法连接。
          <button type="button" class="qr-modal__link" @click="startProxy">去启动</button>
        </p>

        <div v-if="qrImage" class="qr-modal__canvas">
          <img :src="qrImage" alt="移动端代理配置二维码" class="qr-modal__image" />
        </div>
        <div v-else class="qr-modal__state">
          没有可用的局域网地址。当前监听为回环地址（127.0.0.1）或局域网不可用，
          请在「监听配置」中改用 0.0.0.0 或本机局域网 IP。
        </div>

        <div v-if="qrUrl" class="qr-modal__detail">
          <label v-if="payload.ips.length > 1" class="qr-modal__row">
            <span>局域网地址</span>
            <select v-model="selectedIp" class="qr-modal__select" aria-label="选择局域网地址">
              <option v-for="ip in payload.ips" :key="ip" :value="ip">{{ ip }}</option>
            </select>
          </label>
          <div class="qr-modal__row">
            <span>连接串</span>
            <code class="qr-modal__mono qr-modal__url">{{ qrUrl }}</code>
          </div>
          <div class="qr-modal__row">
            <span>CA 指纹</span>
            <code class="qr-modal__mono">{{ payload.fp }}</code>
          </div>
          <p v-if="!payload.caUrl" class="qr-modal__warning">
            CA 下发端点未启动，扫码后请在桌面端手动导出根 CA 安装到手机。
          </p>
        </div>
      </template>
    </div>

    <template #footer>
      <button
        type="button"
        class="qr-modal__btn"
        :disabled="!qrUrl"
        @click="copyUrl"
      >
        复制连接串
      </button>
      <button type="button" class="qr-modal__btn qr-modal__btn--primary" @click="handleClose">
        关闭
      </button>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import QRCode from 'qrcode'
import GModal from '@/components/ui/feedback/GModal.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api'
import { proxyStore } from '@/stores/proxy'
import type { ProxyQrPayload } from '@/services/api/mobileTypes'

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

watch(qrUrl, async (url) => {
  if (!url) {
    qrImage.value = null
    return
  }
  try {
    qrImage.value = await QRCode.toDataURL(url, { width: 208, margin: 1, errorCorrectionLevel: 'M' })
  } catch {
    qrImage.value = null
    errorText.value = '二维码生成失败'
  }
})

watch(() => props.modelValue, (open) => {
  if (open) {
    errorText.value = null
    void refresh()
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
    toast.success('连接串已复制')
  } catch {
    toast.error('复制失败')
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

.qr-modal__btn {
  @apply px-4 py-2 text-sm rounded border border-gray-300 bg-white text-gray-700
         hover:bg-gray-50 disabled:opacity-60;
}

.qr-modal__btn--primary {
  @apply bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700;
}
</style>
