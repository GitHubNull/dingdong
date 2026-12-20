/**
 * HttpMessageSection 的手动流水线视图逻辑（拆出控制 SFC script 行数）：
 * 合成报文、当前视图模式与回退、工具可见性掩码、正文右键菜单、动态页签。
 */

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import type { RequestItem } from '@/services/api'
import { resultToSyntheticMessage } from '@/components/pipeline/manual/manualPipelineUtils'
import type { ManualResultEntry } from '@/stores/pipelineManual'

export type SectionDisplayMode = 'raw' | 'pretty' | 'hex' | 'render' | 'pipeline'

export interface SectionPropsSlice {
  message: RequestItem | null
  type: 'request' | 'response'
  displayMode: SectionDisplayMode
  manualResult?: ManualResultEntry | null
  allowManualPipeline?: boolean
  readonly?: boolean
  showSendToRepeater?: boolean
  showSendToIntruder?: boolean
  showSessionApply?: boolean
}

export function useManualSectionView(options: {
  props: SectionPropsSlice
  emitDisplayMode: (mode: SectionDisplayMode) => void
  emitManualRun: () => void
}) {
  const { props } = options
  const { t } = useI18n()

  const syntheticMessage = computed<RequestItem | null>(() => {
    if (!props.manualResult || !props.message) return null
    return resultToSyntheticMessage(props.message, props.manualResult.result, props.type)
  })

  const pipelineAvailable = computed(() =>
    Boolean(props.manualResult && props.message && syntheticMessage.value)
  )

  // 当前结果消失/源报文不存在时回退原始视图（页签同步消失）
  const viewMode = computed<SectionDisplayMode>(() =>
    props.displayMode === 'pipeline' && !pipelineAvailable.value ? 'raw' : props.displayMode
  )

  const activeMessage = computed<RequestItem | null>(() =>
    viewMode.value === 'pipeline' ? syntheticMessage.value : props.message
  )

  const effectiveReadonly = computed(
    () => Boolean(props.readonly) || viewMode.value === 'pipeline'
  )
  const hasManualBinding = computed(
    () => props.type === 'request' && Boolean(props.message?.manualPipeline)
  )

  // pipeline 页签禁用会原样外发明文的通用工具；绑定条目禁用攻击/未适配外送入口
  const effectiveShowSendToRepeater = computed(
    () => Boolean(props.showSendToRepeater) && viewMode.value !== 'pipeline'
  )
  const effectiveShowSendToIntruder = computed(
    () =>
      Boolean(props.showSendToIntruder) &&
      viewMode.value !== 'pipeline' &&
      !hasManualBinding.value
  )
  const effectiveShowSessionApply = computed(
    () => Boolean(props.showSessionApply) && viewMode.value !== 'pipeline'
  )
  const suppressedTools = computed<string[]>(() => {
    if (viewMode.value === 'pipeline') return ['sendToRepeater', 'sendToIntruder', 'applySession']
    if (hasManualBinding.value) return ['sendToIntruder']
    return []
  })

  const manualMenu = ref({ open: false, x: 0, y: 0 })
  const closeManualMenu = () => {
    manualMenu.value.open = false
  }
  const onBodyContextMenu = (event: MouseEvent) => {
    // 重放器请求区会话菜单优先（与手动入口互斥：重放器不开启 allowManualPipeline）
    if (props.showSessionApply && props.message) {
      event.preventDefault()
      emitSessionMenu(event)
      return
    }
    if (props.allowManualPipeline && props.message && viewMode.value !== 'pipeline') {
      event.preventDefault()
      manualMenu.value = {
        open: true,
        x: Math.max(4, Math.min(event.clientX, window.innerWidth - 224)),
        y: Math.max(4, Math.min(event.clientY, window.innerHeight - 44))
      }
    }
  }
  // 会话菜单事件由外层注入，避免在本模块依赖 emit 全表
  let emitSessionMenu: (event: MouseEvent) => void = () => {}
  const setSessionMenuEmitter = (fn: (event: MouseEvent) => void) => {
    emitSessionMenu = fn
  }
  const onManualMenuPick = () => {
    closeManualMenu()
    options.emitManualRun()
  }
  const onDocClickForManualMenu = () => closeManualMenu()
  const onKeydownForManualMenu = (event: KeyboardEvent) => {
    if (event.key === 'Escape') closeManualMenu()
  }
  watch(
    () => manualMenu.value.open,
    (open) => {
      if (open) {
        document.addEventListener('click', onDocClickForManualMenu)
        document.addEventListener('keydown', onKeydownForManualMenu)
      } else {
        document.removeEventListener('click', onDocClickForManualMenu)
        document.removeEventListener('keydown', onKeydownForManualMenu)
      }
    }
  )
  onBeforeUnmount(() => {
    document.removeEventListener('click', onDocClickForManualMenu)
    document.removeEventListener('keydown', onKeydownForManualMenu)
  })

  const displayTabs = computed<Array<{ value: SectionDisplayMode; label: string }>>(() => {
    const tabs: Array<{ value: SectionDisplayMode; label: string }> = [
      { value: 'raw', label: t('repeater.msgViewer.viewRaw') },
      { value: 'pretty', label: t('repeater.msgViewer.viewPretty') },
      { value: 'hex', label: t('repeater.msgViewer.viewHex') }
    ]
    if (props.type === 'response') {
      tabs.push({ value: 'render', label: t('repeater.msgViewer.viewRender') })
    }
    if (pipelineAvailable.value) {
      tabs.push({ value: 'pipeline', label: t('pipeline.manual.tabLabel') })
    }
    return tabs
  })

  watch(
    () => [props.displayMode, pipelineAvailable.value] as const,
    ([mode, available]) => {
      if (mode === 'pipeline' && !available) options.emitDisplayMode('raw')
    },
    { immediate: true }
  )

  return {
    syntheticMessage,
    pipelineAvailable,
    viewMode,
    activeMessage,
    effectiveReadonly,
    hasManualBinding,
    effectiveShowSendToRepeater,
    effectiveShowSendToIntruder,
    effectiveShowSessionApply,
    suppressedTools,
    manualMenu,
    onBodyContextMenu,
    onManualMenuPick,
    setSessionMenuEmitter,
    displayTabs
  }
}
