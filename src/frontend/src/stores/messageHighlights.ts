/**
 * 报文选区高亮标记的分级持久化 store：
 * - 一次性标记：仅内存（本 Map），模块切换不丢，重启/切换工程后失效；
 * - 永久标记（persist）：防抖写入当前工程 state/highlights.yaml，随 .ddproj 打包，重开恢复。
 * 键 = `${scope}:${id}`（history=报文 ID，repeater=重放标签 ID），各模块独立。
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

export type HighlightSide = 'request' | 'response'
export type SideMarks = Record<HighlightSide, StoredHighlightMark[]>

type PersistedPayload = Record<string, Partial<Record<HighlightSide, StoredHighlightMark[]>>>

const SAVE_DEBOUNCE_MS = 800

const marksByKey = reactive(new Map<string, SideMarks>())
let loaded = false
let loading: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

function emptySideMarks(): SideMarks {
  return { request: [], response: [] }
}

function sameMark(a: StoredHighlightMark, b: StoredHighlightMark): boolean {
  return a.start === b.start && a.end === b.end && (a.color ?? '') === (b.color ?? '') && a.view === b.view
}

/** 读取某键的双侧标记（含一次性与永久），供查看器受控绑定 */
export function getHighlightMarks(key: string): SideMarks {
  return marksByKey.get(key) ?? emptySideMarks()
}

/** 查看器整侧回写：emitted 列表已含全部视图的标记（视图过滤在库内仅影响展示） */
export function setHighlightSideMarks(key: string, side: HighlightSide, ranges: StoredHighlightMark[]): void {
  const entry = marksByKey.get(key) ?? emptySideMarks()
  entry[side] = ranges.map(r => ({ ...r }))
  marksByKey.set(key, entry)
  schedulePersist()
}

function persistedPayload(): PersistedPayload {
  const payload: PersistedPayload = {}
  for (const [key, sides] of marksByKey) {
    const out: Partial<Record<HighlightSide, StoredHighlightMark[]>> = {}
    for (const side of ['request', 'response'] as const) {
      const list = sides[side]
        .filter(m => m.persist)
        .map(({ start, end, color, view }) => ({ start, end, ...(color ? { color } : {}), ...(view ? { view } : {}) }))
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
    await ipcApiService.saveHighlightsState(persistedPayload())
  } catch (error) {
    console.warn('高亮标记 - 永久标记保存失败:', error)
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
export async function loadHighlightMarks(): Promise<void> {
  try {
    const stored = await ipcApiService.getHighlightsState()
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      for (const [key, sides] of Object.entries(stored as PersistedPayload)) {
        if (!sides || typeof sides !== 'object') continue
        const entry = marksByKey.get(key) ?? emptySideMarks()
        for (const side of ['request', 'response'] as const) {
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
  } catch (error) {
    console.warn('高亮标记 - 永久标记恢复失败:', error)
  }
}

/** 首次使用触发加载；工程切换时清空一次性标记并按新工程重载永久标记 */
export function initMessageHighlights(): void {
  if (loaded || loading) return
  loading = loadHighlightMarks().finally(() => {
    loaded = true
    loading = null
  })
  registerProjectFlush(() => persistNow())
  watch(
    () => projectStore.info.value?.path,
    () => {
      marksByKey.clear()
      loaded = false
      loading = loadHighlightMarks().finally(() => {
        loaded = true
        loading = null
      })
    }
  )
}

/** 测试专用：重置全部内存状态 */
export function resetMessageHighlightsForTest(): void {
  marksByKey.clear()
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  loaded = false
  loading = null
}
