/**
 * 画布专用快捷键（Node-RED 风格）：输入框聚焦或模态框打开时不触发；
 * 由 GraphCanvas 挂载，随组件卸载清理。
 */

import { onMounted, onUnmounted } from 'vue'

export interface CanvasShortcutHandlers {
  deleteSelection: () => void
  copySelection: () => void
  cutSelection: () => void
  pasteClipboard: () => void
  duplicateSelection: () => void
  selectAll: () => void
  clearSelection: () => void
  undo: () => void
  redo: () => void
  zoomIn: () => void
  zoomOut: () => void
  resetZoom: () => void
  fitView: () => void
  /** 上下文菜单等临时态：为 true 时除 Esc 外全部忽略。 */
  isBlocked?: () => boolean
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (target.isContentEditable) return true
  return !!target.closest('[contenteditable="true"]')
}

function modalOpen(): boolean {
  return !!document.querySelector('.g-modal-overlay')
}

export function useCanvasShortcuts(handlers: CanvasShortcutHandlers): void {
  function onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing) return
    const target = event.target instanceof HTMLElement ? event.target : document.activeElement
    if (isEditableTarget(target) || modalOpen()) return
    if (handlers.isBlocked?.()) {
      if (event.key === 'Escape') handlers.clearSelection()
      return
    }
    const mod = event.ctrlKey || event.metaKey
    const key = event.key
    if (key === 'Escape') {
      handlers.clearSelection()
      return
    }
    if (!mod && !event.altKey) {
      if (key === 'Delete' || key === 'Backspace') {
        event.preventDefault()
        handlers.deleteSelection()
        return
      }
      if (key === '+' || key === '=') {
        event.preventDefault()
        handlers.zoomIn()
        return
      }
      if (key === '-' || key === '_') {
        event.preventDefault()
        handlers.zoomOut()
        return
      }
      if (key === '0') {
        event.preventDefault()
        handlers.resetZoom()
        return
      }
    }
    if (!mod || event.altKey) return
    if (key === '+' || key === '=') {
      event.preventDefault()
      handlers.zoomIn()
      return
    }
    if (key === '-' || key === '_') {
      event.preventDefault()
      handlers.zoomOut()
      return
    }
    if (key === '0') {
      event.preventDefault()
      handlers.resetZoom()
      return
    }
    switch (key.toLowerCase()) {
      case 'c':
        event.preventDefault()
        handlers.copySelection()
        break
      case 'x':
        event.preventDefault()
        handlers.cutSelection()
        break
      case 'v':
        event.preventDefault()
        handlers.pasteClipboard()
        break
      case 'd':
        event.preventDefault()
        handlers.duplicateSelection()
        break
      case 'a':
        event.preventDefault()
        handlers.selectAll()
        break
      case 'z':
        event.preventDefault()
        if (event.shiftKey) handlers.redo()
        else handlers.undo()
        break
      case 'y':
        event.preventDefault()
        handlers.redo()
        break
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeyDown))
  onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
}
