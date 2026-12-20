import { computed, type ComputedRef, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { decoderStore } from '@/stores/decoder'
import { comparerStore } from '@/stores/comparer'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { useMessageScreenshot } from './useMessageScreenshot'
import type { FullShotOptions } from '@/utils/messageScreenshot'

type DisplayMode = 'raw' | 'pretty' | 'hex' | 'render' | 'pipeline'

interface FontSettings {
  family: string
  size: number
  lineHeight: number
}

interface MessageToolsEmit {
  (event: 'copy', content: string): void
  (event: 'download', content: string, filename: string): void
  (event: 'open-font-settings'): void
  (event: 'send-to-repeater', request: RequestItem): void
  (event: 'apply-session'): void
}

interface UseMessageToolsOptions {
  getTarget: () => HTMLElement | null
  message: () => RequestItem | null
  type: 'request' | 'response'
  displayMode: () => DisplayMode
  fontSettings: () => FontSettings
  isRender: ComputedRef<boolean>
  /** 当前视图下禁用/隐藏的发送类工具键（pipeline 页签抑制通用发送；绑定条目抑制攻击入口） */
  suppressedTools?: () => string[]
  showLineNumbers: Ref<boolean>
  softWrap: Ref<boolean>
  showEol: Ref<boolean>
  generateContent: () => string
  emit: MessageToolsEmit
}

/** 报文工具面板的动作分发与截图 wiring，保持 HttpMessageSection 精简 */
export function useMessageTools(opts: UseMessageToolsOptions) {
  const fullShotOptions = (): FullShotOptions | null => {
    const root = opts.getTarget()
    const message = opts.message()
    if (!root || !message || opts.isRender.value) return null
    if (opts.displayMode() === 'hex') {
      const hex = root.querySelector<HTMLElement>('.http-hex-view')
      return hex ? { kind: 'hex', root: hex } : null
    }
    return {
      kind: 'text',
      text: opts.generateContent(),
      width: root.clientWidth,
      fontFamily: opts.fontSettings().family,
      fontSize: opts.fontSettings().size,
      lineHeight: opts.fontSettings().lineHeight,
      showLineNumbers: opts.showLineNumbers.value,
      softWrap: opts.softWrap.value,
      showEol: opts.showEol.value
    }
  }

  const { capturing, saveVisibleShot, copyVisibleShot, saveFullShot, copyFullShot } = useMessageScreenshot(
    opts.getTarget,
    opts.type,
    fullShotOptions
  )
  const captureDisabled = computed(() => !opts.message() || opts.isRender.value || capturing.value)

  const copyContent = () => {
    if (!opts.message()) return
    opts.emit('copy', opts.generateContent())
  }

  const downloadContent = () => {
    if (!opts.message()) return
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    opts.emit('download', opts.generateContent(), `${opts.type}-${timestamp}.txt`)
  }

  const sendToIntruder = () => {
    const message = opts.message()
    if (message) void intruderTargetsStore.addTargets([message])
  }

  const toolActions: Record<string, () => void> = {
    sendToRepeater: () => {
      const message = opts.message()
      if (message) opts.emit('send-to-repeater', message)
    },
    applySession: () => {
      if (opts.type === 'request' && opts.message()) opts.emit('apply-session')
    },
    sendToIntruder,
    sendToDecoder: () => {
      if (opts.message()) decoderStore.sendToDecoder(opts.generateContent())
    },
    sendToComparerLeft: () => {
      const message = opts.message()
      if (message) comparerStore.sendToComparer(opts.generateContent(), { side: 'left', label: message.url || message.host })
    },
    sendToComparerRight: () => {
      const message = opts.message()
      if (message) comparerStore.sendToComparer(opts.generateContent(), { side: 'right', label: message.url || message.host })
    },
    openFontSettings: () => opts.emit('open-font-settings'),
    copy: copyContent,
    download: downloadContent,
    shotVisibleSave: saveVisibleShot,
    shotVisibleCopy: copyVisibleShot,
    shotFullSave: saveFullShot,
    shotFullCopy: copyFullShot
  }

  const onToolsAction = (key: string) => {
    if (opts.suppressedTools?.().includes(key)) return
    toolActions[key]?.()
  }

  return { capturing, captureDisabled, onToolsAction }
}
