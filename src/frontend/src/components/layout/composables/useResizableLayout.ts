import { ref, type Ref } from 'vue'

interface StoredLayout {
  leftWidth?: number
  topHeight?: number
  editorHeight?: number
}

export interface ResizableLayoutOptions {
  storageKey?: string
  /** 旧键一次性映射：只读不删，避免降级回滚后无值 */
  legacy?: { key: string; topField?: 'topHeight' | 'editorHeight' }
  defaultLeftWidth?: number
  defaultTopHeight?: number
  minLeftWidth?: number
  maxLeftWidth?: number
  minTopHeight?: number
  maxTopHeight?: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function readLayout(key: string): StoredLayout | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as StoredLayout) : null
  } catch {
    return null
  }
}

function pickWidth(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null
}

/**
 * 分割布局百分比：拖拽按下时记录基线，移动中按「基线 + delta」计算。
 * 不能把每次 mousemove 的累计 delta 再加到当前值（会越拖越快）。
 */
export function useResizableLayout(
  containerRef: Ref<HTMLElement | undefined>,
  options: ResizableLayoutOptions
) {
  const {
    storageKey,
    legacy,
    defaultLeftWidth = 50,
    defaultTopHeight = 50,
    minLeftWidth = 25,
    maxLeftWidth = 75,
    minTopHeight = 20,
    maxTopHeight = 80
  } = options

  const leftWidth = ref(defaultLeftWidth)
  const topHeight = ref(defaultTopHeight)

  function load(): void {
    if (!storageKey) return
    let stored = readLayout(storageKey)
    if (!stored && legacy) {
      const old = readLayout(legacy.key)
      if (old) {
        stored = {
          leftWidth: old.leftWidth,
          topHeight: old[legacy.topField ?? 'topHeight']
        }
      }
    }
    if (!stored) return
    const width = pickWidth(stored.leftWidth, minLeftWidth, maxLeftWidth)
    const height = pickWidth(stored.topHeight, minTopHeight, maxTopHeight)
    if (width !== null) leftWidth.value = width
    if (height !== null) topHeight.value = height
  }

  function save(): void {
    if (!storageKey) return
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ leftWidth: leftWidth.value, topHeight: topHeight.value })
      )
    } catch {
      // 存储满时忽略持久化失败
    }
  }

  let baseLeft = leftWidth.value
  let baseTop = topHeight.value

  function horizontalStart(): void {
    baseLeft = leftWidth.value
  }

  function horizontalResize(delta: number): void {
    const width = containerRef.value?.clientWidth ?? 0
    if (!width) return
    leftWidth.value = clamp(baseLeft + (delta / width) * 100, minLeftWidth, maxLeftWidth)
  }

  function horizontalEnd(): void {
    save()
  }

  function verticalStart(): void {
    baseTop = topHeight.value
  }

  function verticalResize(delta: number): void {
    const height = containerRef.value?.clientHeight ?? 0
    if (!height) return
    topHeight.value = clamp(baseTop + (delta / height) * 100, minTopHeight, maxTopHeight)
  }

  function verticalEnd(): void {
    save()
  }

  load()

  return {
    leftWidth,
    topHeight,
    horizontalStart,
    horizontalResize,
    horizontalEnd,
    verticalStart,
    verticalResize,
    verticalEnd
  }
}
