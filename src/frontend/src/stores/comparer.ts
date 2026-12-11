/**
 * 报文比较 store：双侧候选条目、激活选择、三档实时对比
 * 对比经防抖后的 computed 链完成，纯前端零 IPC
 */

import { i18n } from '@/i18n'
import { computed, ref, watch } from 'vue'
import { wordDiff, type WordDiffResult } from '@/utils/compare/wordDiff'
import { lineDiff, type LineDiffResult } from '@/utils/compare/lineDiff'
import { byteDiff, type ByteDiffResult } from '@/utils/compare/byteDiff'
import { truncateText } from '@/utils/compare/limits'
import { moduleFlash } from './moduleFlash'
import { navigationStore } from './navigation'

export type ComparerSide = 'left' | 'right'
export type CompareMode = 'words' | 'lines' | 'bytes'
export type ComparerItemSource = 'paste' | 'file' | 'send'
export type ComparerLayout = 'left-right' | 'top-bottom'

export interface ComparerItem {
  id: number
  label: string
  text: string
  bytes: Uint8Array
  source: ComparerItemSource
  truncated: boolean
  byteLength: number
  ts: number
}

export type CompareResult =
  | { kind: 'words'; data: WordDiffResult }
  | { kind: 'lines'; data: LineDiffResult }
  | { kind: 'bytes'; data: ByteDiffResult }

const DEBOUNCE_MS = 300
const MODE_STORAGE_KEY = 'dingdong_comparer_mode'
const LAYOUT_STORAGE_KEY = 'dingdong_comparer_layout'

const leftItems = ref<ComparerItem[]>([])
const rightItems = ref<ComparerItem[]>([])
const activeLeftId = ref<number | null>(null)
const activeRightId = ref<number | null>(null)
const mode = ref<CompareMode>(loadMode())
const layout = ref<ComparerLayout>(loadLayout())
let itemSeq = 0

function loadMode(): CompareMode {
  if (typeof localStorage === 'undefined') return 'words'
  const saved = localStorage.getItem(MODE_STORAGE_KEY)
  return saved === 'lines' || saved === 'bytes' ? saved : 'words'
}

function loadLayout(): ComparerLayout {
  if (typeof localStorage === 'undefined') return 'left-right'
  return localStorage.getItem(LAYOUT_STORAGE_KEY) === 'top-bottom' ? 'top-bottom' : 'left-right'
}

function itemsOf(side: ComparerSide) {
  return side === 'left' ? leftItems : rightItems
}

function activeIdOf(side: ComparerSide) {
  return side === 'left' ? activeLeftId : activeRightId
}

const activeLeft = computed(() => leftItems.value.find(i => i.id === activeLeftId.value) ?? null)
const activeRight = computed(() => rightItems.value.find(i => i.id === activeRightId.value) ?? null)

// 防抖后的激活对，驱动计算链（避免点选即重算大报文）
const debouncedLeft = ref<ComparerItem | null>(null)
const debouncedRight = ref<ComparerItem | null>(null)
const debouncedMode = ref<CompareMode>(mode.value)
let debounceTimer: ReturnType<typeof setTimeout> | undefined

watch([activeLeft, activeRight, mode], () => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedLeft.value = activeLeft.value
    debouncedRight.value = activeRight.value
    debouncedMode.value = mode.value
  }, DEBOUNCE_MS)
}, { immediate: true })

const compareResult = computed<CompareResult | null>(() => {
  const a = debouncedLeft.value
  const b = debouncedRight.value
  if (!a || !b) return null
  if (debouncedMode.value === 'words') return { kind: 'words', data: wordDiff(a.text, b.text) }
  if (debouncedMode.value === 'lines') return { kind: 'lines', data: lineDiff(a.text, b.text) }
  return { kind: 'bytes', data: byteDiff(a.bytes, b.bytes) }
})

const similarity = computed<number | null>(() => {
  const r = compareResult.value
  if (!r) return null
  return r.data.similarity
})

function addItem(side: ComparerSide, text: string, source: ComparerItemSource, label?: string): ComparerItem {
  const { text: trimmed, truncated } = truncateText(text)
  const bytes = new TextEncoder().encode(trimmed)
  itemSeq += 1
  const item: ComparerItem = {
    id: itemSeq,
    label: label?.trim() || i18n.global.t('comparer.itemDefault', { n: itemSeq }),
    text: trimmed,
    bytes,
    source,
    truncated,
    byteLength: bytes.byteLength,
    ts: Date.now()
  }
  const items = itemsOf(side)
  items.value = [...items.value, item]
  activeIdOf(side).value = item.id
  return item
}

/** Load 文件路径：字节优先，text 有损展示、bytes 保真 */
function addItemBytes(side: ComparerSide, bytes: Uint8Array, source: ComparerItemSource, label?: string): ComparerItem {
  const { text, truncated } = truncateText(new TextDecoder('utf-8', { fatal: false }).decode(bytes))
  itemSeq += 1
  const item: ComparerItem = {
    id: itemSeq,
    label: label?.trim() || i18n.global.t('comparer.itemDefault', { n: itemSeq }),
    text,
    bytes,
    source,
    truncated,
    byteLength: bytes.byteLength,
    ts: Date.now()
  }
  const items = itemsOf(side)
  items.value = [...items.value, item]
  activeIdOf(side).value = item.id
  return item
}

function removeItem(side: ComparerSide, id: number): void {
  const items = itemsOf(side)
  const rest = items.value.filter(i => i.id !== id)
  items.value = rest
  const activeId = activeIdOf(side)
  if (activeId.value === id) {
    activeId.value = rest.length > 0 ? rest[rest.length - 1].id : null
  }
}

function clearSide(side: ComparerSide): void {
  itemsOf(side).value = []
  activeIdOf(side).value = null
}

/** 同侧重排或跨侧移动；targetIndex 为插入前视觉位置（插入到该位置之前）。 */
function moveItems(ids: number[], targetSide: ComparerSide, targetIndex: number): void {
  if (ids.length === 0) return
  const sourceSide: ComparerSide | null = leftItems.value.some(i => i.id === ids[0])
    ? 'left'
    : rightItems.value.some(i => i.id === ids[0]) ? 'right' : null
  if (!sourceSide) return

  const sourceItems = itemsOf(sourceSide).value
  const byId = new Map(sourceItems.map(i => [i.id, i]))
  const moved = ids.map(id => byId.get(id)).filter((i): i is ComparerItem => Boolean(i))
  if (moved.length === 0) return

  const movedIds = new Set(moved.map(i => i.id))
  const remaining = sourceItems.filter(i => !movedIds.has(i.id))
  const sourceActive = activeIdOf(sourceSide)
  if (sourceActive.value !== null && movedIds.has(sourceActive.value)) {
    sourceActive.value = remaining.length > 0 ? remaining[remaining.length - 1].id : null
  }

  if (sourceSide === targetSide) {
    const head = sourceItems.slice(0, Math.max(0, Math.min(targetIndex, sourceItems.length)))
    const removedBefore = head.filter(i => movedIds.has(i.id)).length
    const insertAt = Math.max(0, Math.min(targetIndex - removedBefore, remaining.length))
    itemsOf(targetSide).value = [...remaining.slice(0, insertAt), ...moved, ...remaining.slice(insertAt)]
    activeIdOf(targetSide).value = moved[0].id
    return
  }

  itemsOf(sourceSide).value = remaining
  const targetItems = itemsOf(targetSide).value
  const insertAt = Math.max(0, Math.min(targetIndex, targetItems.length))
  itemsOf(targetSide).value = [...targetItems.slice(0, insertAt), ...moved, ...targetItems.slice(insertAt)]
  activeIdOf(targetSide).value = moved[0].id
}

function setActive(side: ComparerSide, id: number): void {
  if (itemsOf(side).value.some(i => i.id === id)) {
    activeIdOf(side).value = id
  }
}

function setMode(next: CompareMode): void {
  mode.value = next
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(MODE_STORAGE_KEY, next)
  }
}

function setLayout(next: ComparerLayout): void {
  layout.value = next
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(LAYOUT_STORAGE_KEY, next)
  }
}

function renameItem(side: ComparerSide, id: number, label: string): void {
  const item = itemsOf(side).value.find(i => i.id === id)
  if (item && label.trim()) item.label = label.trim()
}

/** 联动入口：把内容追加到指定侧（默认左）并切到该模块 */
function sendToComparer(text: string, opts?: { side?: ComparerSide; label?: string }): void {
  addItem(opts?.side ?? 'left', text, 'send', opts?.label)
  moduleFlash.notifyModuleSent('comparer')
  navigationStore.openModule('comparer')
}

export const comparerStore = {
  leftItems,
  rightItems,
  activeLeftId,
  activeRightId,
  activeLeft,
  activeRight,
  mode,
  layout,
  compareResult,
  similarity,
  addItem,
  addItemBytes,
  removeItem,
  clearSide,
  moveItems,
  setActive,
  setMode,
  setLayout,
  renameItem,
  sendToComparer
}
