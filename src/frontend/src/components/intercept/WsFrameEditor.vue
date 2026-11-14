<template>
  <div class="ws-frame-editor">
    <div class="editor-header">
      <div class="request-info">
        <span class="method method-ws">
          WS {{ frame?.direction === 'c2s' ? '↑' : '↓' }}
        </span>
        <span class="frame-chip">{{ frame?.frameType === 'binary' ? 'BINARY' : 'TEXT' }}</span>
        <span class="direction-label">{{ frame?.direction === 'c2s' ? t('proxy.intercept.wsFrame.send') : t('proxy.intercept.wsFrame.recv') }}</span>
        <span class="url">{{ frame?.url || '' }}</span>
      </div>
    </div>

    <div v-if="loadError" class="load-error">
      {{ loadError }}
    </div>

    <div class="frame-body">
      <label class="body-label">{{ t('proxy.intercept.wsFrame.bodyLabel') }}</label>
      <textarea
        v-if="frame?.frameType !== 'binary'"
        ref="frameTextareaRef"
        v-model="frameText"
        class="frame-textarea"
        spellcheck="false"
        @keydown="onFrameKeydown"
      />
      <div v-else class="hex-editor-wrap">
        <HttpHexView
          :content="''"
          :bytes="frameBytes"
          :editable="true"
          @update-bytes="onBytesUpdate"
        />
      </div>
    </div>

    <div class="action-buttons">
      <button @click="resetToOriginal" class="reset-btn" :disabled="!hasModifications">
        <RiRefreshLine size="16" class="mr-1" />
        {{ t('proxy.intercept.wsFrame.reset') }}
      </button>
      <button @click="forwardOriginal" class="forward-btn">
        <RiSendPlaneLine size="16" class="mr-1" />
        {{ t('proxy.intercept.wsFrame.fwdOriginal') }}
      </button>
      <button @click="forwardModified" class="forward-modified-btn" :disabled="!hasModifications">
        <RiSendPlaneLine size="16" class="mr-1" />
        {{ t('proxy.intercept.wsFrame.fwdModified') }}
      </button>
      <button @click="dropFrame" class="drop-btn">
        <RiCloseLine size="16" class="mr-1" />
        {{ t('proxy.intercept.wsFrame.drop') }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, nextTick, onMounted, ref } from 'vue'
import { deleteLineAt, isDeleteLineShortcut } from '@/utils/deleteLine'

const { t } = useI18n()
import { ipcApiService } from '@/services/api/ipcApiService'
import { base64ToBytes, bytesToBase64 } from '@/utils/encoding'
import HttpHexView from '@/components/views/http/HttpHexView.vue'
import { RiRefreshLine, RiSendPlaneLine, RiCloseLine } from '@remixicon/vue'

interface WsQueueFrame {
  id: string
  url: string
  kind?: string
  direction?: string
  frameType?: string
  body?: string
  requestBody?: string
}

const props = defineProps<{
  requestId: string
}>()

const emit = defineEmits<{
  forward: [id: string, action: 'forward' | 'forward_modified' | 'drop']
}>()

const frame = ref<WsQueueFrame | null>(null)
const originalText = ref('')
const frameText = ref('')
const frameTextareaRef = ref<HTMLTextAreaElement>()
const originalBytes = ref<Uint8Array>(new Uint8Array())
const frameBytes = ref<Uint8Array>(new Uint8Array())
const loadError = ref('')

const isBinary = computed(() => frame.value?.frameType === 'binary')

const hasModifications = computed(() => {
  if (!frame.value) return false
  if (isBinary.value) {
    return frameBytes.value.length !== originalBytes.value.length ||
      frameBytes.value.some((b, i) => b !== originalBytes.value[i])
  }
  return frameText.value !== originalText.value
})

const loadFrame = async () => {
  try {
    const queue = await ipcApiService.getInterceptQueue()
    const item = queue.find(entry => String(entry.id) === String(props.requestId))
    if (!item) {
      loadError.value = t('proxy.intercept.wsFrame.notFound', { id: props.requestId })
      return
    }
    const body = typeof item.requestBody === 'string' && item.requestBody.length > 0
      ? item.requestBody
      : (typeof item.body === 'string' ? item.body : '')
    frame.value = {
      id: String(item.id),
      url: item.url,
      kind: item.kind,
      direction: item.direction,
      frameType: item.frame_type ?? item.frameType,
      body
    }
    if (frame.value.frameType === 'binary') {
      const bytes = base64ToBytes(body) ?? new Uint8Array()
      originalBytes.value = bytes
      frameBytes.value = new Uint8Array(bytes)
    } else {
      originalText.value = body
      frameText.value = body
    }
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  }
}

const resetToOriginal = () => {
  if (isBinary.value) {
    frameBytes.value = new Uint8Array(originalBytes.value)
  } else {
    frameText.value = originalText.value
  }
}

const onBytesUpdate = (bytes: Uint8Array) => {
  frameBytes.value = bytes
}

const onFrameKeydown = (event: KeyboardEvent) => {
  if (!isDeleteLineShortcut(event)) return
  event.preventDefault()
  const textarea = event.target as HTMLTextAreaElement
  const result = deleteLineAt(textarea.value, textarea.selectionStart, textarea.selectionEnd)
  frameText.value = result.text
  nextTick(() => {
    frameTextareaRef.value?.focus()
    frameTextareaRef.value?.setSelectionRange(result.caret, result.caret)
  })
}

const forwardOriginal = async () => {
  try {
    await ipcApiService.forwardInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'forward')
  } catch (error) {
    console.error('Failed to forward original frame:', error)
  }
}

const forwardModified = async () => {
  try {
    const modifiedFrame = isBinary.value
      ? { payloadBase64: bytesToBase64(frameBytes.value) }
      : { text: frameText.value }
    await ipcApiService.modifyInterceptedRequest(props.requestId, { modified_frame: modifiedFrame })
    await ipcApiService.forwardInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'forward_modified')
  } catch (error) {
    console.error('Failed to forward modified frame:', error)
  }
}

const dropFrame = async () => {
  try {
    await ipcApiService.dropInterceptedRequest(props.requestId)
    emit('forward', props.requestId, 'drop')
  } catch (error) {
    console.error('Failed to drop frame:', error)
  }
}

onMounted(loadFrame)
</script>

<style scoped>
.ws-frame-editor {
  @apply h-full flex flex-col;
}

.editor-header {
  @apply flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-gray-50;
}

.request-info {
  @apply flex items-center gap-2 min-w-0;
}

.method {
  @apply px-2 py-0.5 text-xs font-bold rounded shrink-0;
}

.method-ws {
  @apply bg-purple-100 text-purple-800;
}

.frame-chip {
  @apply px-1.5 py-0.5 text-xs font-semibold rounded bg-purple-50 text-purple-600 shrink-0;
}

.direction-label {
  @apply text-xs text-gray-500 shrink-0;
}

.url {
  @apply text-sm text-gray-700 truncate;
}

.load-error {
  @apply px-3 py-2 text-sm text-red-600;
}

.frame-body {
  @apply flex-1 flex flex-col p-2 min-h-0;
}

.body-label {
  @apply text-xs text-gray-500 mb-1;
}

.frame-textarea {
  @apply flex-1 w-full resize-none border border-gray-300 rounded p-2 font-mono text-sm;
}

.hex-editor-wrap {
  @apply flex-1 border border-gray-300 rounded overflow-auto min-h-0;
}

.action-buttons {
  @apply flex items-center gap-2 px-3 py-2 border-t border-gray-200 bg-gray-50;
}

.action-buttons button {
  @apply flex items-center px-3 py-1.5 text-sm rounded transition-colors;
}

.reset-btn {
  @apply text-gray-600 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed;
}

.forward-btn {
  @apply text-blue-600 hover:bg-blue-50;
}

.forward-modified-btn {
  @apply text-green-600 hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed;
}

.drop-btn {
  @apply text-red-600 hover:bg-red-50 ml-auto;
}
</style>
