/**
 * HttpMessageSection 应用适配层逻辑：把旧 Section 契约接到库 GHttpMessagePanel。
 * 负责 RequestItem ↔ 库 payload/meta、编辑阻断与回写、手动流水线、发送目标与导出。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RequestItem } from '@/services/api'
import type { ManualResultEntry } from '@/stores/pipelineManual'
import { useMessageTransfer } from '@/composables/useMessageTransfer'
import { useHeaderViewOptions } from './headerViewOptions'
import { useManualSectionView } from './useManualSectionView'
import { useViewerExport } from './useViewerExport'
import { parseMessageBytes, textToMessageBytes } from './messageBytes'
import {
  buildSendTargets,
  editBlockReasonOf,
  messageContentOf,
  messageMetaOf,
  messagePayloadOf,
  runSendTarget
} from './viewerAdapters'
import type { DisplayMode, FontSettings, MessageKind } from './viewerAdapters'
import type {
  ExportFormat,
  HttpContextMenuMode,
  HttpExtraView,
  HttpMessagePayload,
  HttpRenderServices,
  SendTarget
} from './viewerAdapters'

export interface SectionAdapterProps {
  message: RequestItem | null
  type: MessageKind
  displayMode: DisplayMode
  fontSettings: FontSettings
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
  readonly?: boolean
  allowManualPipeline?: boolean
  manualResult?: ManualResultEntry | null
}

type LooseEmit = (event: any, ...args: any[]) => void

export function useSectionAdapter(props: SectionAdapterProps, emit: LooseEmit) {
  const { t } = useI18n()
  const rootRef = ref<HTMLElement | null>(null)
  const panelRef = ref<any>(null)
  const textEditError = ref(false)

  const manual = useManualSectionView({
    props,
    emitDisplayMode: mode => emit('update:displayMode', mode),
    emitContextMenu: pos => emit('context-menu', pos)
  })
  const {
    viewMode, activeMessage, effectiveReadonly, hasManualBinding,
    pipelineAvailable, suppressedTools
  } = manual

  const activePayload = computed(() => messagePayloadOf(activeMessage.value, props.type))
  const meta = computed(() =>
    messageMetaOf(activeMessage.value, props.type, t('repeater.msgViewer.decoded'))
  )

  const extraViews = computed<HttpExtraView[]>(() =>
    pipelineAvailable.value
      ? [{ id: 'pipeline', label: t('pipeline.manual.tabLabel'), view: 'raw' }]
      : []
  )

  const blockReason = computed(() =>
    effectiveReadonly.value ? null : editBlockReasonOf(props.message, props.type)
  )
  const editable = computed(() =>
    !effectiveReadonly.value && !blockReason.value && viewMode.value !== 'pipeline'
  )

  const editNotice = computed(() => {
    if (effectiveReadonly.value || !props.message) return ''
    if (viewMode.value === 'hex' || viewMode.value === 'render') return ''
    if (textEditError.value) return t('repeater.msgSection.editorInvalid')
    if (blockReason.value === 'encoded') return t('repeater.msgSection.editBlockedEncoded')
    if (blockReason.value === 'binary') return t('repeater.msgSection.editBlockedBinary')
    return ''
  })

  watch(() => [props.message?.id, props.type, props.displayMode], () => {
    textEditError.value = false
  })

  const sendTargets = computed<SendTarget[]>(() => {
    const suppressed = suppressedTools.value ?? []
    void suppressed
    return buildSendTargets({
      kind: props.type,
      view: viewMode.value,
      showSendToRepeater: props.showSendToRepeater,
      showSendToIntruder: props.showSendToIntruder,
      showSessionApply: props.showSessionApply,
      hasManualBinding: hasManualBinding.value,
      t
    })
  })

  const contextMenuMode = computed<HttpContextMenuMode>(() =>
    props.showSessionApply || props.allowManualPipeline ? 'custom' : 'library'
  )

  const headerViewOptions = useHeaderViewOptions()

  const emptyTitle = computed(() =>
    props.type === 'request'
      ? t('repeater.msgSection.emptyRequest')
      : t('repeater.msgSection.emptyResponse')
  )
  const emptyHint = computed(() =>
    props.type === 'request'
      ? t('repeater.msgSection.emptyRequestHint')
      : t('repeater.msgSection.emptyResponseHint')
  )

  const { copyText, downloadText } = useMessageTransfer()
  const renderServices: HttpRenderServices = {
    copyText,
    saveFile: (content: string, filename: string) => { void downloadText({ content, filename }) }
  }

  const { runExport } = useViewerExport({
    getRoot: () => rootRef.value,
    getActiveMessage: () => activeMessage.value,
    getContent: () => messageContentOf(activeMessage.value, props.type),
    getMode: () => viewMode.value,
    getPanelState: () => panelRef.value?.state,
    getFontSettings: () => props.fontSettings,
    onCopy: (_kind, content) => emit('copy', content),
    onDownload: (_kind, content, filename) => emit('download', content, filename)
  })

  function onViewChange(view: string): void {
    emit('update:displayMode', view as DisplayMode)
  }

  function onPayloadUpdate(payload: HttpMessagePayload): void {
    if (!props.message) return
    const textEncoded = typeof payload.content === 'string'
    const bytes = textEncoded
      ? textToMessageBytes(payload.content as string)
      : payload.content as Uint8Array
    const updated = parseMessageBytes(props.message, props.type, bytes, { textEncoded })
    if (!updated) {
      textEditError.value = true
      return
    }
    textEditError.value = false
    emit('update-bytes', bytes, { textEncoded })
  }

  function onContextMenu(pos: { x: number; y: number; kind: MessageKind }): void {
    if (props.showSessionApply && props.message) {
      emit('session-menu', { x: pos.x, y: pos.y })
      return
    }
    if (props.allowManualPipeline && props.message && viewMode.value !== 'pipeline') {
      emit('context-menu', { x: pos.x, y: pos.y })
    }
  }

  function onSendTo(targetId: string): void {
    const content = messageContentOf(activeMessage.value, props.type)
    runSendTarget(targetId, {
      kind: props.type,
      content,
      message: props.message,
      sendToRepeater: request => emit('send-to-repeater', request),
      applySession: () => emit('apply-session')
    })
  }

  function onExport(format: ExportFormat): void {
    runExport(format, props.type, messageContentOf(activeMessage.value, props.type))
  }

  return {
    rootRef, panelRef, activePayload, meta, viewMode, editable, editNotice, textEditError,
    extraViews, contextMenuMode, sendTargets, renderServices, emptyTitle, emptyHint, headerViewOptions,
    onViewChange, onPayloadUpdate, onContextMenu, onSendTo, onExport
  }
}
