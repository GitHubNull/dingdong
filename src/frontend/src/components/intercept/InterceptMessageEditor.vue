<!--
  拦截内联报文编辑器（Burp 风格）
  选中队列条目后直接在右侧查看器中编辑报文（复用重放器 HttpMessageSection），
  转发时发送修改后的内容；未修改则原样转发；可直接丢弃。WebSocket 帧内嵌 WsFrameEditor。
-->
<template>
  <div class="intercept-message-editor">
    <div v-if="!entry" class="flex h-full items-center justify-center">
      <GEmpty :description="t('proxy.intercept.empty')" />
    </div>

    <!-- WS 帧：复用现有帧编辑器（已含内联编辑 + 原样/修改转发 + 丢弃） -->
    <WsFrameEditor
      v-else-if="isWsEntry"
      :key="entry.id"
      :request-id="entry.id"
      @forward="onWsDone"
    />

    <template v-else>
      <!-- 条目信息行 -->
      <div class="editor-info">
        <span class="method-badge" :class="methodClass">{{ entry.method }}</span>
        <span class="info-url" :title="entry.url">{{ entry.url }}</span>
        <span v-if="entry.timestamp" class="info-time">{{ formatTime(entry.timestamp) }}</span>
        <span v-if="dirty" class="modified-badge">{{ t('proxy.intercept.modified') }}</span>
        <button
          class="action-btn font-btn"
          :title="t('repeater.msgSection.fontSettings')"
          :aria-label="t('repeater.msgSection.fontSettings')"
          @click="showFontSettings = true"
        >
          <DdQuill size="14" />
        </button>
      </div>

      <!-- 可编辑报文查看器（原始/美化/十六进制） -->
      <div class="editor-body">
        <HttpMessageSection
          v-if="draft"
          :message="draft"
          :type="isResponseEntry ? 'response' : 'request'"
          v-model:display-mode="displayMode"
          :font-settings="fontSettings"
          @update-bytes="onBytesEdited"
          @copy="handleCopy"
          @download="handleDownload"
          @open-font-settings="showFontSettings = true"
        />
      </div>

      <div v-if="parseError" class="parse-error">
        {{ t('proxy.intercept.inline.parseError') }}
      </div>

      <!-- 操作栏：恢复原状 / 丢弃 / 转发 -->
      <div class="editor-actionbar">
        <button
          class="action-btn reset-btn"
          :disabled="!dirty"
          :title="t('proxy.intercept.inline.reset')"
          @click="resetDraft"
        >
          <DdRefresh size="15" class="mr-1" />
          {{ t('proxy.intercept.inline.reset') }}
        </button>
        <span class="edit-hint">{{ t('proxy.intercept.inline.editHint') }}</span>
        <button
          class="action-btn drop-btn"
          :disabled="busy"
          :title="t('proxy.intercept.dropRequest')"
          @click="dropEntry"
        >
          <DdDelete size="15" class="mr-1" />
          {{ t('proxy.intercept.dropRequest') }}
        </button>
        <button
          class="action-btn forward-btn"
          :disabled="busy || parseError"
          :title="t('proxy.intercept.forwardRequest')"
          @click="forwardEntry"
        >
          <DdSend size="15" class="mr-1" />
          {{ t('proxy.intercept.forwardRequest') }}
        </button>
      </div>

      <FontSettingsDialog
        v-if="showFontSettings"
        v-model="showFontSettings"
        :settings="fontSettings"
        @update="fontSettings = { ...$event }"
        @close="showFontSettings = false"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatTimeOnly } from '@/stores/datetimeFormat'
import { computed, ref, watch } from 'vue'
import { DdDelete, DdQuill, DdRefresh, DdSend } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import HttpMessageSection from '@/components/repeater/HttpMessageSection.vue'
import FontSettingsDialog from '@/components/common/FontSettingsDialog.vue'
import WsFrameEditor from './WsFrameEditor.vue'
import { parseMessageBytes, buildMessageBytes } from '@/components/repeater/composables/messageBytes'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { snapshotCodeFont } from '@/stores/codeFont'
import { methodHighlightEnabled } from '@/stores/syntaxHighlight'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { RequestItem } from '@/services/api'
import type { InterceptedRequest } from '../panels/composables/useInterceptQueue'
import {
  bytesEqual,
  buildModifiedRequest,
  buildModifiedResponse,
  toRequestItem,
  toResponseItem
} from './composables/interceptMessageDraft'

const { t } = useI18n()
const { copyText, downloadText } = useMessageTransfer()

const props = defineProps<{
  entry: InterceptedRequest | null
}>()

const emit = defineEmits<{
  done: [id: string, action: 'forward' | 'forward_modified' | 'drop']
}>()

const isWsEntry = computed(() => props.entry?.kind === 'websocket')
const isResponseEntry = computed(() => props.entry?.kind === 'response')

type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render'

const draft = ref<RequestItem | null>(null)
const originalDraft = ref<RequestItem | null>(null)
const parsed = ref<RequestItem | null>(null)
const editedBytes = ref<Uint8Array | null>(null)
const baselineBytes = ref<Uint8Array>(new Uint8Array())
const parseError = ref(false)
const busy = ref(false)
const showFontSettings = ref(false)
const displayMode = ref<DisplayMode>('raw')
const fontSettings = ref(snapshotCodeFont())

const dirty = computed(() =>
  editedBytes.value !== null && !bytesEqual(editedBytes.value, baselineBytes.value)
)

const methodClass = computed(() => {
  if (!methodHighlightEnabled.value) return 'method-default'
  const classes: Record<string, string> = {
    GET: 'method-get', POST: 'method-post', PUT: 'method-put', DELETE: 'method-delete',
    PATCH: 'method-patch', HEAD: 'method-head', OPTIONS: 'method-options'
  }
  return classes[props.entry?.method ?? ''] || 'method-default'
})

const formatTime = (timestamp: Date): string => formatTimeOnly(timestamp)

// 条目切换（含被 30s 自动放行后清空）时重建编辑草稿。
// 只监听 id：后端 modify/其他条目变化都会广播 queueUpdated 并以新对象重放整条队列，
// 若按对象引用监听会误清编辑中的草稿与 dirty 状态。
watch(() => props.entry?.id, () => {
  const entry = props.entry
  parsed.value = null
  editedBytes.value = null
  parseError.value = false
  if (!entry || entry.kind === 'websocket') {
    draft.value = null
    originalDraft.value = null
    baselineBytes.value = new Uint8Array()
    return
  }
  const initial = entry.kind === 'response' ? toResponseItem(entry) : toRequestItem(entry)
  draft.value = initial
  originalDraft.value = initial
  baselineBytes.value = buildMessageBytes(
    initial,
    entry.kind === 'response' ? 'response' : 'request'
  ).bytes
}, { immediate: true })

const onBytesEdited = (bytes: Uint8Array, meta?: { textEncoded?: boolean }) => {
  if (!draft.value) return
  const type = isResponseEntry.value ? 'response' : 'request'
  const updated = parseMessageBytes(draft.value, type, bytes, meta)
  if (!updated) {
    parseError.value = true
    editedBytes.value = bytes
    return
  }
  parseError.value = false
  parsed.value = updated
  editedBytes.value = bytes
  draft.value = updated
}

const resetDraft = () => {
  const entry = props.entry
  if (!entry) return
  const initial = entry.kind === 'response' ? toResponseItem(entry) : toRequestItem(entry)
  parsed.value = null
  editedBytes.value = null
  parseError.value = false
  draft.value = initial
  originalDraft.value = initial
}

const forwardEntry = async () => {
  const entry = props.entry
  if (!entry || busy.value) return
  // 在 await 前捕获编辑状态：modify 会触发 queueUpdated 以新对象重放入口，
  // 若期间读响应式引用会被重置为 null 导致静默失败
  const currentParsed = parsed.value
  const isDirty = dirty.value
  busy.value = true
  try {
    if (isDirty && currentParsed) {
      if (isResponseEntry.value) {
        await ipcApiService.modifyInterceptedRequest(entry.id, {
          modified_response: buildModifiedResponse(currentParsed)
        })
        await ipcApiService.forwardInterceptedRequest(entry.id)
      } else {
        await ipcApiService.modifyInterceptedRequest(entry.id, {
          modified_request: buildModifiedRequest(currentParsed)
        })
        // 插件已解码体被改动时，Forward 需经 encode 链加密回线缆格式
        const bodyChanged = currentParsed.requestBody !== (originalDraft.value?.requestBody ?? '')
        const encode = Boolean(originalDraft.value?.bodyDecoded) && bodyChanged
        await ipcApiService.forwardInterceptedRequest(entry.id, encode ? true : undefined)
      }
      emit('done', entry.id, 'forward_modified')
    } else {
      await ipcApiService.forwardInterceptedRequest(entry.id)
      emit('done', entry.id, 'forward')
    }
  } catch (error) {
    console.error('Failed to forward intercepted entry:', error)
  } finally {
    busy.value = false
  }
}

const dropEntry = async () => {
  const entry = props.entry
  if (!entry || busy.value) return
  busy.value = true
  try {
    await ipcApiService.dropInterceptedRequest(entry.id)
    emit('done', entry.id, 'drop')
  } catch (error) {
    console.error('Failed to drop intercepted entry:', error)
  } finally {
    busy.value = false
  }
}

const onWsDone = (id: string, action: 'forward' | 'forward_modified' | 'drop') => {
  emit('done', id, action)
}

const handleCopy = async (content: string) => {
  try {
    await copyText(content)
  } catch (error) {
    console.error('复制失败:', error)
  }
}

const handleDownload = async (content: string, filename: string) => {
  await downloadText({ content, filename })
}
</script>

<style scoped src="./InterceptMessageEditor.styles.css"></style>
