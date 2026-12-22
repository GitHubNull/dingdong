/**
 * 报文查看器导出/截图编排：把库 GHttpMessageToolbar 的 export 事件映射到
 * 应用现有截图（可视/完整长图、复制/下载）与剪贴板动作。
 */
import { useMessageScreenshot } from './useMessageScreenshot'
import type { FullShotOptions } from '@/utils/messageScreenshot'
import type { RequestItem } from '@/services/api'
import type { DisplayMode, ExportFormat, FontSettings, MessageKind } from './viewerAdapters'

export interface PanelViewState {
  showLineNumbers?: boolean
  wordWrap?: boolean
  showWhitespace?: boolean
  fontSize?: number
}

export interface ViewerExportContext {
  getRoot: () => HTMLElement | null
  getActiveMessage: (kind: MessageKind) => RequestItem | null
  getContent: (kind: MessageKind) => string
  getMode: (kind: MessageKind) => DisplayMode
  getPanelState: (kind: MessageKind) => PanelViewState | undefined
  getFontSettings: () => FontSettings
  onCopy: (kind: MessageKind, content: string) => void
  onDownload: (kind: MessageKind, content: string, filename: string) => void
}

function resolvePanelContent(root: HTMLElement | null, kind: MessageKind): HTMLElement | null {
  if (!root) return null
  const scoped = root.querySelector<HTMLElement>(
    `[data-kind="${kind}"] .g-http-message-panel__content`
  )
  if (scoped) return scoped
  return root.querySelector<HTMLElement>('.g-http-message-panel__content') ?? root
}

function resolveHexRoot(root: HTMLElement | null, kind: MessageKind): HTMLElement | null {
  if (!root) return null
  const scoped = root.querySelector<HTMLElement>(`[data-kind="${kind}"] .g-http-hex-view`)
  if (scoped) return scoped
  return root.querySelector<HTMLElement>('.g-http-hex-view')
}

export function useViewerExport(ctx: ViewerExportContext) {
  const fullOptionsFor = (kind: MessageKind): FullShotOptions | null => {
    const message = ctx.getActiveMessage(kind)
    const mode = ctx.getMode(kind)
    if (!message || mode === 'render') return null
    const root = ctx.getRoot()
    if (mode === 'hex') {
      const hex = resolveHexRoot(root, kind)
      return hex ? { kind: 'hex', root: hex } : null
    }
    const target = resolvePanelContent(root, kind)
    if (!target) return null
    const state = ctx.getPanelState(kind)
    const font = ctx.getFontSettings()
    return {
      kind: 'text',
      text: ctx.getContent(kind),
      width: target.clientWidth || 800,
      fontFamily: font.family,
      fontSize: state?.fontSize ?? font.size,
      lineHeight: font.lineHeight,
      showLineNumbers: state?.showLineNumbers ?? true,
      softWrap: state?.wordWrap ?? true,
      showEol: state?.showWhitespace ?? false
    }
  }

  const makeShots = (kind: MessageKind) => useMessageScreenshot(
    () => resolvePanelContent(ctx.getRoot(), kind),
    kind,
    () => fullOptionsFor(kind)
  )

  const shots: Record<MessageKind, ReturnType<typeof makeShots>> = {
    request: makeShots('request'),
    response: makeShots('response')
  }

  const canShoot = (kind: MessageKind): boolean =>
    Boolean(ctx.getActiveMessage(kind)) && ctx.getMode(kind) !== 'render'

  const runExport = (format: ExportFormat, kind: MessageKind, content: string): void => {
    switch (format) {
      case 'copy':
        ctx.onCopy(kind, content)
        break
      case 'download': {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
        ctx.onDownload(kind, content, `${kind}-${timestamp}.txt`)
        break
      }
      case 'visiblePng':
        if (canShoot(kind)) void shots[kind].saveVisibleShot()
        break
      case 'copyVisible':
        if (canShoot(kind)) void shots[kind].copyVisibleShot()
        break
      case 'fullPng':
        if (canShoot(kind)) void shots[kind].saveFullShot()
        break
      case 'copyFull':
        if (canShoot(kind)) void shots[kind].copyFullShot()
        break
      default:
        break
    }
  }

  return { runExport }
}
