/**
 * 报文标记（选区高亮 + 行号书签注释）的分级持久化 store：
 * - 一次性标记：仅内存（本 Map），模块切换不丢，重启/切换工程后失效；
 * - 永久标记（persist）：防抖写入当前工程 state/highlights.yaml 与 state/bookmarks.yaml，
 *   随 .ddproj 打包，重开恢复。
 * 键 = `${scope}:${id}`（history=报文 ID，repeater=重放标签 ID），各模块独立；
 * 标记带创建视图标签（raw/pretty），渲染过滤在库面板层完成（按视图记忆）。
 */
import { reactive, watch } from 'vue'
import { ipcApiService } from '@/services/api/ipcApiService'
import { projectStore, registerProjectFlush } from '@/stores/project'

export interface StoredHighlightMark {
  start: number
  end: number
  color?: string
  persist?: boolean
  view?: 'raw' | 'pretty'
}

export interface StoredBookmarkMark {
  line: number
  note?: string
  icon?: string
  color?: string
  persist?: boolean
  view?: 'raw' | 'pretty'
}

export type HighlightSide = 'request' | 'response'
export type SideMarks = Record<HighlightSide, StoredHighlightMark[]>
export type SideBookmarks = Record<HighlightSide, StoredBookmarkMark[]>

type PersistedHighlights = Record<string, Partial<Record<HighlightSide, StoredHighlightMark[]>>>
type PersistedBookmarks = Record<string, Partial<Record<HighlightSide, StoredBookmarkMark[]>>>

const SAVE_DEBOUNCE_MS = 800
const SIDES = ['request', 'response'] as const

const marksByKey = reactive(new Map<string, SideMarks>())
const bookmarksByKey = reactive(new Map<string, SideBookmarks>())
let loaded = false
let loading: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

function emptySideMarks(): SideMarks {
  return { request: [], response: [] }
}

function emptySideBookmarks(): SideBookmarks {
  return { request: [], response: [] }
}

function sameMark(a: StoredHighlightMark, b: StoredHighlightMark): boolean {
  return a.start === b.start && a.end === b.end && (a.color ?? '') === (b.color ?? '') && a.view === b.view
}

function sameBookmark(a: StoredBookmarkMark, b: StoredBookmarkMark): boolean {
  return a.line === b.line && a.view === b.view && (a.note ?? '') === (b.note ?? '')
}

/** 读取某键的双侧高亮（含一次性与永久），供查看器受控绑定 */
export function getHighlightMarks(key: string): SideMarks {
  return marksByKey.get(key) ?? emptySideMarks()
}

/** 读取某键的双侧书签注释 */
export function getBookmarkMarks(key: string): SideBookmarks {
  return bookmarksByKey.get(key) ?? emptySideBookmarks()
}

/** 查看器整侧回写：emitted 列表已含全部视图的标记（视图过滤在库内仅影响展示） */
export function setHighlightSideMarks(key: string, side: HighlightSide, ranges: StoredHighlightMark[]): void {
  const entry = marksByKey.get(key) ?? emptySideMarks()
  entry[side] = ranges.map(r => ({ ...r }))
  marksByKey.set(key, entry)
  schedulePersist()
}

export function setBookmarkSideMarks(key: string, side: HighlightSide, list: StoredBookmarkMark[]): void {
  const entry = bookmarksByKey.get(key) ?? emptySideBookmarks()
  entry[side] = list.map(b => ({ ...b }))
  bookmarksByKey.set(key, entry)
  schedulePersist()
}

function persistedHighlights(): PersistedHighlights {
  const payload: PersistedHighlights = {}
  for (const [key, sides] of marksByKey) {
    const out: Partial<Record<HighlightSide, StoredHighlightMark[]>> = {}
    for (const side of SIDES) {
      const list = sides[side]
        .filter(m => m.persist)
        .map(({ start, end, color, view }) => ({ start, end, ...(color ? { color } : {}), ...(view ? { view } : {}) }))
      if (list.length) out[side] = list
    }
    if (Object.keys(out).length) payload[key] = out
  }
  return payload
}

function persistedBookmarks(): PersistedBookmarks {
  const payload: PersistedBookmarks = {}
  for (const [key, sides] of bookmarksByKey) {
    const out: Partial<Record<HighlightSide, StoredBookmarkMark[]>> = {}
    for (const side of SIDES) {
      const list = sides[side]
        .filter(b => b.persist)
        .map(({ line, note, icon, color, view }) => ({
          line,
          ...(note ? { note } : {}),
          ...(icon ? { icon } : {}),
          ...(color ? { color } : {}),
          ...(view ? { view } : {})
        }))
      if (list.length) out[side] = list
    }
    if (Object.keys(out).length) payload[key] = out
  }
  return payload
}

async function persistNow(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  if (!loaded) return
  try {
    await ipcApiService.saveHighlightsState(persistedHighlights())
    await ipcApiService.saveBookmarksState(persistedBookmarks())
  } catch (error) {
    console.warn('报文标记 - 永久标记保存失败:', error)
  }
}

function schedulePersist(): void {
  if (!loaded) return
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    void persistNow()
  }, SAVE_DEBOUNCE_MS)
}

/** 从工程状态恢复永久标记；一次性标记仅活在内存，加载时合入不覆盖 */
export async function loadAnnotationMarks(): Promise<void> {
  try {
    const storedHl = await ipcApiService.getHighlightsState()
    if (storedHl && typeof storedHl === 'object' && !Array.isArray(storedHl)) {
      for (const [key, sides] of Object.entries(storedHl as PersistedHighlights)) {
        if (!sides || typeof sides !== 'object') continue
        const entry = marksByKey.get(key) ?? emptySideMarks()
        for (const side of SIDES) {
          const persisted = Array.isArray(sides[side]) ? sides[side]! : []
          const merged = [...entry[side]]
          for (const mark of persisted) {
            const restored: StoredHighlightMark = { ...mark, persist: true }
            if (!merged.some(m => sameMark(m, restored))) merged.push(restored)
          }
          entry[side] = merged
        }
        marksByKey.set(key, entry)
      }
    }
    const storedBm = await ipcApiService.getBookmarksState()
    if (storedBm && typeof storedBm === 'object' && !Array.isArray(storedBm)) {
      for (const [key, sides] of Object.entries(storedBm as PersistedBookmarks)) {
        if (!sides || typeof sides !== 'object') continue
        const entry = bookmarksByKey.get(key) ?? emptySideBookmarks()
        for (const side of SIDES) {
          const persisted = Array.isArray(sides[side]) ? sides[side]! : []
          const merged = [...entry[side]]
          for (const mark of persisted) {
            const restored: StoredBookmarkMark = { ...mark, persist: true }
            if (!merged.some(b => sameBookmark(b, restored))) merged.push(restored)
          }
          entry[side] = merged
        }
        bookmarksByKey.set(key, entry)
      }
    }
  } catch (error) {
    console.warn('报文标记 - 永久标记恢复失败:', error)
  }
}

/** 首次使用触发加载；工程切换时清空一次性标记并按新工程重载永久标记 */
export function initMessageAnnotations(): void {
  if (loaded || loading) return
  loading = loadAnnotationMarks().finally(() => {
    loaded = true
    loading = null
  })
  registerProjectFlush(() => persistNow())
  watch(
    () => projectStore.info.value?.path,
    () => {
      marksByKey.clear()
      bookmarksByKey.clear()
      loaded = false
      loading = loadAnnotationMarks().finally(() => {
        loaded = true
        loading = null
      })
    }
  )
}

/** 测试专用：重置全部内存状态 */
export function resetMessageAnnotationsForTest(): void {
  marksByKey.clear()
  bookmarksByKey.clear()
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  loaded = false
  loading = null
}
