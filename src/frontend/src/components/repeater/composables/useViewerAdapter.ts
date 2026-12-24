/**
 * HttpMessageViewer 应用适配层逻辑：把旧 Viewer 契约接到库 GHttpMessageViewer。
 * 负责双侧 payload/meta、按侧视图状态、手动流水线集成、编辑回写、发送目标与导出。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RequestItem } from '@/services/api'
import { useViewerAnnotations } from './useViewerAnnotations'
import { useHeaderViewOptions } from './headerViewOptions'
import { createViewerScreenshotServices } from './viewerScreenshotServices'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { resultToSyntheticMessage } from '@/components/pipeline/manual/manualPipelineUtils'
import { useManualViewerIntegration } from './useManualViewerIntegration'
import { useViewerExport } from './useViewerExport'
import { parseMessageBytes, textToMessageBytes } from './messageBytes'
import {
  buildSendTargets,
  contentTypeOf,
  editBlockReasonOf,
  messageContentOf,
  messageMetaOf,
  messagePayloadOf,
  runSendTarget,
  type DisplayMode,
  type ExportFormat,
  type FontSettings,
  type HttpContextMenuMode,
  type HttpExtraView,
  type HttpMessageMeta,
  type HttpMessagePayload,
  type HttpRenderServices,
  type MessageKind,
  type SendTarget
} from './viewerAdapters'

export interface ViewerAdapterProps {
  request: RequestItem | null
  response?: RequestItem | null
  viewMode?: 'tabs' | 'horizontal' | 'vertical'
  fontSettings: FontSettings
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  readonly?: boolean
  requestReadonly?: boolean
  allowManualPipeline?: boolean
  /** 高亮标记持久化键（如 history:12 / repeater:3）；不传则标记仅存在查看器组件内（卸载即丢） */
  highlightKey?: string | null
}

type LooseEmit = (event: any, ...args: any[]) => void

function splitHeadBodyText(content: string): { head: string; body: string } {
  const match = /\r?\n\r?\n/.exec(content)
  if (!match || match.index === undefined) return { head: content, body: '' }
  return { head: content.slice(0, match.index), body: content.slice(match.index + match[0].length) }
}

function defaultDisplayModeOf(message: RequestItem | null | undefined, kind: MessageKind): 'raw' | 'pretty' {
  const content = messageContentOf(message ?? null, kind)
  if (!content) return 'raw'
  const { body } = splitHeadBodyText(content)
  if (!body) return 'raw'
  try {
    JSON.parse(body)
    return 'pretty'
  } catch {
    return body.trim().startsWith('<') ? 'pretty' : 'raw'
  }
}

export function useViewerAdapter(props: ViewerAdapterProps, emit: LooseEmit) {
  const { t } = useI18n()
  const rootRef = ref<HTMLElement | null>(null)
  const viewerRef = ref<any>(null)

  const activeTab = ref<MessageKind>('request')
  const requestDisplayMode = ref<DisplayMode>('raw')
  const responseDisplayMode = ref<DisplayMode>('raw')
  const requestError = ref(false)
  const responseError = ref(false)

  watch(
    () => props.request?.id,
    () => {
      requestError.value = false
      responseError.value = false
      requestDisplayMode.value = defaultDisplayModeOf(props.request, 'request')
      responseDisplayMode.value = defaultDisplayModeOf(props.response, 'response')
    },
    { immediate: true }
  )

  watch(
    () => [props.request?.id, Boolean(props.response)] as const,
    ([id, hasResponse], previous) => {
      if (!previous || id !== previous[0]) return
      if (!hasResponse) {
        if (responseDisplayMode.value === 'pipeline') responseDisplayMode.value = 'raw'
      } else if (!previous[1]) {
        responseDisplayMode.value = defaultDisplayModeOf(props.response, 'response')
      }
    },
    { immediate: true }
  )

  const { requestManualEntry, responseManualEntry } = useManualViewerIntegration({
    allowManualPipeline: () => Boolean(props.allowManualPipeline),
    request: () => props.request,
    response: () => props.response,
    activeTab,
    requestDisplayMode,
    responseDisplayMode
  })

  watch(requestManualEntry, entry => {
    if (!entry && requestDisplayMode.value === 'pipeline') requestDisplayMode.value = 'raw'
  })
  watch([responseManualEntry, () => props.response], ([entry, response]) => {
    if ((!entry || !response) && responseDisplayMode.value === 'pipeline') {
      responseDisplayMode.value = 'raw'
    }
  })

  const requestEffectiveMode = computed<DisplayMode>(() =>
    requestDisplayMode.value === 'pipeline' && requestManualEntry.value ? 'pipeline' : requestDisplayMode.value
  )
  const responseEffectiveMode = computed<DisplayMode>(() =>
    responseDisplayMode.value === 'pipeline' && responseManualEntry.value && props.response
      ? 'pipeline'
      : responseDisplayMode.value
  )

  const activeRequestMessage = computed<RequestItem | null>(() => {
    if (requestEffectiveMode.value === 'pipeline' && requestManualEntry.value && props.request) {
      return resultToSyntheticMessage(props.request, requestManualEntry.value.result, 'request')
    }
    return props.request
  })
  const activeResponseMessage = computed<RequestItem | null>(() => {
    if (responseEffectiveMode.value === 'pipeline' && responseManualEntry.value && props.response) {
      return resultToSyntheticMessage(props.response, responseManualEntry.value.result, 'response')
    }
    return props.response ?? null
  })

  const activeMessageOf = (kind: MessageKind): RequestItem | null =>
    kind === 'request' ? activeRequestMessage.value : activeResponseMessage.value
  const effectiveModeOf = (kind: MessageKind): DisplayMode =>
    kind === 'request' ? requestEffectiveMode.value : responseEffectiveMode.value
  const baseMessageOf = (kind: MessageKind): RequestItem | null =>
    kind === 'request' ? props.request : props.response ?? null

  // 编辑草稿：中间态报文格式非法（如行内尚无冒号）时不回滚显示内容，
  // 草稿优先于存储内容展示，用户可继续输入；合法后落库并清除草稿。
  const editDrafts = ref<Partial<Record<MessageKind, string>>>({})

  const requestPayload = computed<HttpMessagePayload | null>(() => {
    const draft = editDrafts.value.request
    if (draft !== undefined && props.request) {
      return { content: draft, contentType: contentTypeOf(props.request, 'request') }
    }
    return messagePayloadOf(activeRequestMessage.value, 'request')
  })
  const responsePayload = computed<HttpMessagePayload | null>(() => {
    const draft = editDrafts.value.response
    if (draft !== undefined && props.response) {
      return { content: draft, contentType: contentTypeOf(props.response, 'response') }
    }
    return messagePayloadOf(activeResponseMessage.value, 'response')
  })

  const decodedLabel = computed(() => t('repeater.msgViewer.decoded'))
  const requestMeta = computed<HttpMessageMeta | undefined>(() => {
    const meta = messageMetaOf(activeRequestMessage.value, 'request', decodedLabel.value)
    if (!meta) return undefined
    return { ...meta, badges: props.request?.decodedBy?.length ? [decodedLabel.value] : [] }
  })
  const responseMeta = computed<HttpMessageMeta | undefined>(() =>
    messageMetaOf(activeResponseMessage.value, 'response', decodedLabel.value)
  )

  const requestReadonlyValue = computed(() => Boolean(props.requestReadonly ?? props.readonly))
  const requestBlock = computed(() =>
    requestReadonlyValue.value ? null : editBlockReasonOf(props.request, 'request')
  )
  const responseBlock = computed(() =>
    props.readonly ? null : editBlockReasonOf(props.response ?? null, 'response')
  )
  const requestEditable = computed(() =>
    !requestReadonlyValue.value && !requestBlock.value && requestEffectiveMode.value !== 'pipeline'
  )
  const responseEditable = computed(() =>
    !props.readonly && !responseBlock.value && responseEffectiveMode.value !== 'pipeline'
  )

  const noticeOf = (
    kind: MessageKind,
    readonly: boolean,
    block: 'binary' | 'encoded' | null,
    error: boolean,
    mode: DisplayMode
  ): string => {
    if (readonly || !baseMessageOf(kind)) return ''
    if (mode === 'hex' || mode === 'render') return ''
    if (error) return t('repeater.msgSection.editorInvalid')
    if (block === 'encoded') return t('repeater.msgSection.editBlockedEncoded')
    if (block === 'binary') return t('repeater.msgSection.editBlockedBinary')
    return ''
  }
  const requestNotice = computed(() =>
    noticeOf('request', requestReadonlyValue.value, requestBlock.value, requestError.value, requestEffectiveMode.value)
  )
  const responseNotice = computed(() =>
    noticeOf('response', Boolean(props.readonly), responseBlock.value, responseError.value, responseEffectiveMode.value)
  )

  const extraViewsByKind = computed<Partial<Record<MessageKind, HttpExtraView[]>>>(() => ({
    request: requestManualEntry.value && props.request
      ? [{ id: 'pipeline', label: t('pipeline.manual.tabLabel'), view: 'raw' }]
      : [],
    response: responseManualEntry.value && props.response
      ? [{ id: 'pipeline', label: t('pipeline.manual.tabLabel'), view: 'raw' }]
      : []
  }))

  const hasManualBinding = computed(() => Boolean(props.request?.manualPipeline))

  const { viewerHighlights, viewerBookmarks, onHighlightsUpdate, onBookmarksUpdate } =
    useViewerAnnotations(() => props.highlightKey ?? null)
  const sendTargetsByKind = computed<Partial<Record<MessageKind, SendTarget[]>>>(() => ({
    request: buildSendTargets({
      kind: 'request',
      view: requestEffectiveMode.value,
      showSendToRepeater: props.showSendToRepeater,
      showSendToIntruder: props.showSendToIntruder,
      showSessionApply: props.showSessionApply,
      hasManualBinding: hasManualBinding.value,
      t
    }),
    response: buildSendTargets({ kind: 'response', view: responseEffectiveMode.value, t })
  }))

  const contextMenuMode = computed<HttpContextMenuMode>(() =>
    props.showSessionApply || props.allowManualPipeline ? 'custom' : 'library'
  )

  const emptyRequest = computed(() => ({
    title: t('repeater.msgSection.emptyRequest'),
    hint: t('repeater.msgSection.emptyRequestHint')
  }))
  const emptyResponse = computed(() => ({
    title: t('repeater.msgSection.emptyResponse'),
    hint: t('repeater.msgSection.emptyResponseHint')
  }))

  const { copyText, downloadText } = useMessageTransfer()
  const renderServices: HttpRenderServices = {
    copyText,
    saveFile: (content: string, filename: string) => { void downloadText({ content, filename }) }
  }

  // 库内置截图+标注的宿主接管：保存走系统对话框，复制走 Tauri 剪贴板（WebView 无 PNG 剪贴板）
  const screenshotServices = createViewerScreenshotServices()

  const { runExport } = useViewerExport({
    getRoot: () => rootRef.value,
    getActiveMessage: kind => activeMessageOf(kind),
    getContent: kind => messageContentOf(activeMessageOf(kind), kind),
    getMode: kind => effectiveModeOf(kind),
    getPanelState: kind => viewerRef.value?.getPanelState?.(kind),
    getFontSettings: () => props.fontSettings,
    onCopy: (kind, content) => emit('copy', { type: kind, content }),
    onDownload: (kind, content, filename) => emit('download', { type: kind, content, filename })
  })

  function setActiveTab(kind: MessageKind): void {
    activeTab.value = kind
  }

  function onRequestViewUpdate(view: string): void {
    requestDisplayMode.value = view as DisplayMode
  }
  function onResponseViewUpdate(view: string): void {
    responseDisplayMode.value = view as DisplayMode
  }

  function onPayloadUpdate(kind: MessageKind, payload: HttpMessagePayload): void {
    const base = baseMessageOf(kind)
    if (!base) return
    const textEncoded = typeof payload.content === 'string'
    const bytes = textEncoded
      ? textToMessageBytes(payload.content as string)
      : payload.content as Uint8Array
    const updated = parseMessageBytes(base, kind, bytes, { textEncoded })
    if (!updated) {
      if (textEncoded) editDrafts.value[kind] = payload.content as string
      if (kind === 'request') requestError.value = true
      else responseError.value = true
      return
    }
    delete editDrafts.value[kind]
    if (kind === 'request') requestError.value = false
    else responseError.value = false
    emit(kind === 'request' ? 'update-request-bytes' : 'update-response-bytes', bytes, { textEncoded })
  }

  // 切换报文条目/手动流水线结果时丢弃未落库草稿
  watch(() => [props.request?.id, props.response?.id], () => (editDrafts.value = {}))

  function onViewerContextMenu(pos: { x: number; y: number; kind: MessageKind }): void {
    if (props.showSessionApply && pos.kind === 'request' && props.request) {
      emit('session-menu', { x: pos.x, y: pos.y })
      return
    }
    if (props.allowManualPipeline && baseMessageOf(pos.kind) && effectiveModeOf(pos.kind) !== 'pipeline') {
      emit('context-menu', { x: pos.x, y: pos.y, side: pos.kind })
    }
  }

  function onSendTo(targetId: string, payload: { kind: MessageKind; content: string }): void {
    runSendTarget(targetId, {
      kind: payload.kind,
      content: payload.content,
      message: baseMessageOf(payload.kind),
      sendToRepeater: request => emit('send-to-repeater', request),
      applySession: () => emit('apply-session')
    })
  }

  function onExport(format: ExportFormat, payload: { kind: MessageKind; content: string }): void {
    // PNG 四种格式由库内置截图+标注接管（builtinScreenshot），应用侧仅处理复制/下载
    if (format !== 'copy' && format !== 'download') return
    runExport(format, payload.kind, payload.content)
  }

  return {
    rootRef, viewerRef, activeTab, setActiveTab,
    requestPayload, responsePayload, requestMeta, responseMeta,
    requestDisplayMode: requestEffectiveMode, responseDisplayMode: responseEffectiveMode,
    requestEditable, responseEditable, requestNotice, responseNotice,
    extraViewsByKind, sendTargetsByKind, contextMenuMode,
    emptyRequest, emptyResponse, renderServices, screenshotServices,
    headerViewOptions: useHeaderViewOptions(),
    viewerHighlights, viewerBookmarks, onHighlightsUpdate, onBookmarksUpdate,
    onRequestViewUpdate, onResponseViewUpdate, onPayloadUpdate, onViewerContextMenu,
    onSendTo, onExport
  }
}
