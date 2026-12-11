import { ref } from 'vue'
import { comparerStore, type ComparerItem, type ComparerSide } from '@/stores/comparer'

const DRAG_THRESHOLD_PX = 4
const AUTO_SCROLL_EDGE_PX = 32
const AUTO_SCROLL_MAX_STEP = 14
const DRAG_CURSOR_CLASS = 'comparer-dnd-active'

export interface ComparerDropTarget {
  side: ComparerSide
  index: number
}

export interface ComparerDragPreviewItem {
  id: number
  label: string
  byteLength: number
  source: ComparerItem['source']
}

export interface ComparerDragState {
  ids: number[]
  sourceSide: ComparerSide
  items: ComparerDragPreviewItem[]
  x: number
  y: number
}

export function resolveDragIds(
  pressedId: number,
  selected: ReadonlySet<number>,
  items: readonly ComparerItem[]
): number[] {
  if (!selected.has(pressedId)) return [pressedId]
  return items.filter(i => selected.has(i.id)).map(i => i.id)
}

export function computeDropIndex(
  rows: readonly { top: number; height: number }[],
  clientY: number
): number {
  for (let i = 0; i < rows.length; i++) {
    if (clientY < rows[i].top + rows[i].height / 2) return i
  }
  return rows.length
}

export function computeAutoScrollDelta(clientY: number, top: number, bottom: number): number {
  const edge = Math.min(AUTO_SCROLL_EDGE_PX, (bottom - top) / 4)
  if (edge <= 0) return 0
  if (clientY < top + edge) {
    return -Math.max(1, Math.ceil(((top + edge - clientY) / edge) * AUTO_SCROLL_MAX_STEP))
  }
  if (clientY > bottom - edge) {
    return Math.max(1, Math.ceil(((clientY - (bottom - edge)) / edge) * AUTO_SCROLL_MAX_STEP))
  }
  return 0
}

const selectedIds = ref<Set<number>>(new Set())
const dragState = ref<ComparerDragState | null>(null)
const dropTarget = ref<ComparerDropTarget | null>(null)
const panelEls = new Map<ComparerSide, HTMLElement>()
const listEls = new Map<ComparerSide, HTMLElement>()
let suppressNextClick = false
let previousUserSelect = ''
let autoScrollFrame: number | null = null
let lastClientX = 0
let lastClientY = 0

function itemsOf(side: ComparerSide): ComparerItem[] {
  return side === 'left' ? comparerStore.leftItems.value : comparerStore.rightItems.value
}

function activeIdOf(side: ComparerSide): number | null {
  return side === 'left' ? comparerStore.activeLeftId.value : comparerStore.activeRightId.value
}

function setPanelEl(side: ComparerSide, el: Element | null): void {
  if (el instanceof HTMLElement) panelEls.set(side, el)
  else panelEls.delete(side)
}

function setListEl(side: ComparerSide, el: Element | null): void {
  if (el instanceof HTMLElement) listEls.set(side, el)
  else listEls.delete(side)
}

function isSelected(id: number): boolean {
  return selectedIds.value.has(id)
}

function setSelection(ids: Iterable<number>): void {
  selectedIds.value = new Set(ids)
}

function toggleSelection(id: number): void {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function onRowClick(event: MouseEvent, side: ComparerSide, id: number): void {
  if (suppressNextClick) {
    suppressNextClick = false
    return
  }
  if (event.ctrlKey || event.metaKey) {
    if (event.shiftKey) {
      selectRange(side, id, true)
    } else {
      toggleSelection(id)
    }
    return
  }
  if (event.shiftKey) {
    selectRange(side, id, false)
    return
  }
  setSelection([id])
  comparerStore.setActive(side, id)
}

function selectRange(side: ComparerSide, targetId: number, additive: boolean): void {
  const items = itemsOf(side)
  const anchorId = activeIdOf(side)
  const anchorIndex = anchorId === null ? -1 : items.findIndex(i => i.id === anchorId)
  const targetIndex = items.findIndex(i => i.id === targetId)
  if (targetIndex < 0) return
  if (anchorIndex < 0) {
    setSelection([targetId])
    return
  }
  const [from, to] = anchorIndex <= targetIndex
    ? [anchorIndex, targetIndex]
    : [targetIndex, anchorIndex]
  const range = items.slice(from, to + 1).map(i => i.id)
  if (additive) {
    setSelection([...selectedIds.value, ...range])
  } else {
    setSelection(range)
  }
}

function onRowPointerDown(event: PointerEvent, side: ComparerSide, id: number): void {
  if (event.button !== 0) return
  if ((event.target as HTMLElement | null)?.closest('button, input')) return

  const startX = event.clientX
  const startY = event.clientY
  let dragging = false

  const cleanup = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKeyDown, true)
    stopAutoScroll()
    document.documentElement.classList.remove(DRAG_CURSOR_CLASS)
    if (dragging) {
      document.body.style.userSelect = previousUserSelect
      dragState.value = null
      dropTarget.value = null
    }
  }

  const onMove = (moveEvent: PointerEvent) => {
    lastClientX = moveEvent.clientX
    lastClientY = moveEvent.clientY
    if (!dragging) {
      const dx = moveEvent.clientX - startX
      const dy = moveEvent.clientY - startY
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
      dragging = true
      previousUserSelect = document.body.style.userSelect
      document.body.style.userSelect = 'none'
      document.documentElement.classList.add(DRAG_CURSOR_CLASS)
      const sourceItems = itemsOf(side)
      const ids = resolveDragIds(id, selectedIds.value, sourceItems)
      setSelection(ids)
      const idSet = new Set(ids)
      dragState.value = {
        ids,
        sourceSide: side,
        items: sourceItems
          .filter(item => idSet.has(item.id))
          .map(item => ({ id: item.id, label: item.label, byteLength: item.byteLength, source: item.source })),
        x: startX,
        y: startY
      }
      startAutoScroll()
    }
    moveEvent.preventDefault()
    if (dragState.value) {
      dragState.value.x = moveEvent.clientX
      dragState.value.y = moveEvent.clientY
    }
    dropTarget.value = hitTestDropTarget(moveEvent.clientX, moveEvent.clientY)
  }

  const onUp = () => {
    if (dragging) {
      suppressNextClick = true
      // 浏览器在 pointerup 后同步派发 click；跨面板落点不在行上时 click 不经过 onRowClick，
      // 用宏任务复位防止吞掉用户下一次正常点击。
      setTimeout(() => { suppressNextClick = false }, 0)
      const target = dropTarget.value
      const state = dragState.value
      if (target && state) {
        comparerStore.moveItems(state.ids, target.side, target.index)
      }
    }
    cleanup()
  }

  const onCancel = () => {
    if (dragging) {
      suppressNextClick = true
      setTimeout(() => { suppressNextClick = false }, 0)
    }
    cleanup()
  }

  const onKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key !== 'Escape' || !dragging) return
    keyEvent.preventDefault()
    keyEvent.stopPropagation()
    onCancel()
  }

  window.addEventListener('pointermove', onMove, { passive: false })
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKeyDown, true)
}

function hitTestSide(clientX: number, clientY: number): ComparerSide | null {
  for (const side of ['left', 'right'] as const) {
    const panel = panelEls.get(side)
    if (!panel) continue
    const rect = panel.getBoundingClientRect()
    if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
      return side
    }
  }
  return null
}

function hitTestDropTarget(clientX: number, clientY: number): ComparerDropTarget | null {
  const side = hitTestSide(clientX, clientY)
  if (!side) return null
  const list = listEls.get(side)
  if (!list) return null
  const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-comparer-row]'))
    .map(row => row.getBoundingClientRect())
  return { side, index: computeDropIndex(rows, clientY) }
}

function stopAutoScroll(): void {
  if (autoScrollFrame !== null) cancelAnimationFrame(autoScrollFrame)
  autoScrollFrame = null
}

function startAutoScroll(): void {
  if (autoScrollFrame !== null) return
  const step = () => {
    autoScrollFrame = null
    if (!dragState.value) return
    const side = hitTestSide(lastClientX, lastClientY)
    const list = side ? listEls.get(side) : undefined
    if (side && list) {
      const rect = list.getBoundingClientRect()
      const delta = computeAutoScrollDelta(lastClientY, rect.top, rect.bottom)
      if (delta !== 0 && list.scrollHeight > list.clientHeight) {
        const before = list.scrollTop
        list.scrollTop += delta
        if (list.scrollTop !== before) {
          dropTarget.value = hitTestDropTarget(lastClientX, lastClientY)
        }
      }
    }
    autoScrollFrame = requestAnimationFrame(step)
  }
  autoScrollFrame = requestAnimationFrame(step)
}

export function useItemListDnd() {
  return {
    selectedIds,
    dragState,
    dropTarget,
    setPanelEl,
    setListEl,
    isSelected,
    onRowClick,
    onRowPointerDown
  }
}
