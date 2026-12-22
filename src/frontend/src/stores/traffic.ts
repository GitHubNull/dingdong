import { computed, ref } from 'vue'
import type { RequestItem, TrafficConfig } from '@/services/api'
import { defaultTrafficConfig, mapTrafficEntry } from '@/services/api/trafficTypes'
import { ipcApiService } from '@/services/api/ipcApiService'
import { applyResponseUpdate, createCapturedRequest } from './requestEvents'

export const TRAFFIC_PAGE_SIZE = 200
export const TRAFFIC_MAX_ENTRIES = 5000
export const TRAFFIC_FLUSH_DELAY_MS = 120

function compareIdDesc(a: RequestItem, b: RequestItem): number {
  return Number(b.id) - Number(a.id)
}

function dedupeById(items: RequestItem[]): RequestItem[] {
  const seen = new Set<string>()
  const result: RequestItem[] = []
  for (const item of items) {
    const key = String(item.id)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

/** 合并入口：incoming 优先覆盖同 id 项，按 id 倒序，可选截断最旧。 */
export function mergeTrafficEntries(
  existing: RequestItem[],
  incoming: RequestItem[],
  limit: number = TRAFFIC_MAX_ENTRIES
): RequestItem[] {
  if (incoming.length === 0) return existing
  return dedupeById([...incoming, ...existing]).sort(compareIdDesc).slice(0, limit)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const items = ref<RequestItem[]>([])
const total = ref(0)
const hasMore = ref(false)
const loading = ref(false)
const loadingMore = ref(false)
const initialized = ref(false)
const error = ref('')
const config = ref<TrafficConfig>(defaultTrafficConfig())
const recording = computed(() => config.value.recording)

let initPromise: Promise<void> | null = null
let listenersRegistered = false

// 捕获事件合批：高频事件先进暂存区，延迟一次性应用到列表（同 id 只保留最新）
const pendingUpserts = new Map<string, RequestItem>()
const pendingResponses = new Map<string, any>()
const pendingMetadata: any[] = []
let pendingFlushHandle: ReturnType<typeof setTimeout> | null = null

function schedulePendingFlush(): void {
  if (pendingFlushHandle !== null) return
  pendingFlushHandle = setTimeout(() => {
    pendingFlushHandle = null
    const upserts = [...pendingUpserts.values()]
    const responses = [...pendingResponses.values()]
    const metadata = pendingMetadata.splice(0)
    pendingUpserts.clear()
    pendingResponses.clear()
    for (const item of upserts) trafficStore.upsert(item)
    for (const response of responses) trafficStore.applyResponse(response)
    for (const data of metadata) trafficStore.applyMetadata(data)
  }, TRAFFIC_FLUSH_DELAY_MS)
}

/** 丢弃尚未应用的暂存事件（清空/整页替换/删除条目后调用，避免过期事件回灌） */
function cancelPendingFlush(): void {
  if (pendingFlushHandle !== null) {
    clearTimeout(pendingFlushHandle)
    pendingFlushHandle = null
  }
  pendingUpserts.clear()
  pendingResponses.clear()
  pendingMetadata.length = 0
}

function queueUpsert(item: RequestItem): void {
  const id = String(item.id)
  const previous = pendingUpserts.get(id)
  pendingUpserts.set(id, previous ? { ...previous, ...item } : item)
  schedulePendingFlush()
}

function queueResponse(response: any): void {
  const id = String(response?.request_id ?? response?.requestId ?? '')
  if (!id) return
  pendingResponses.set(id, response)
  schedulePendingFlush()
}

function queueMetadata(data: any): void {
  pendingMetadata.push(data)
  schedulePendingFlush()
}

function registerListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true
  ipcApiService.onRequestCaptured((payload) => {
    const item = createCapturedRequest(payload)
    if (item?.loggerCaptured) queueUpsert(item)
  })
  ipcApiService.onTrafficEntryPromoted((payload) => {
    const item = mapTrafficEntry(payload)
    if (item) queueUpsert(item)
  })
  ipcApiService.onResponseCaptured((response) => queueResponse(response))
  ipcApiService.onRequestUpdated((data) => queueMetadata(data))
}

async function applyPage(
  page: { items: RequestItem[]; total: number; hasMore: boolean },
  mode: 'replace' | 'append'
): Promise<void> {
  if (mode === 'replace') {
    cancelPendingFlush()
    items.value = page.items
  } else {
    items.value = mergeTrafficEntries(items.value, page.items, Number.POSITIVE_INFINITY)
  }
  total.value = page.total
  hasMore.value = page.hasMore
  initialized.value = true
}

export const trafficStore = {
  items,
  total,
  hasMore,
  loading,
  loadingMore,
  initialized,
  error,
  config,
  recording,

  async init(): Promise<void> {
    registerListeners()
    if (initialized.value) return
    if (initPromise) return initPromise
    const promise = (async () => {
      loading.value = true
      error.value = ''
      try {
        const [loadedConfig, page] = await Promise.all([
          ipcApiService.getTrafficConfig(),
          ipcApiService.getTrafficRequests(null, TRAFFIC_PAGE_SIZE)
        ])
        config.value = loadedConfig
        await applyPage(page, 'replace')
      } catch (cause) {
        error.value = messageOf(cause)
        throw cause
      } finally {
        loading.value = false
        initPromise = null
      }
    })()
    initPromise = promise
    return promise
  },

  async refresh(): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      const page = await ipcApiService.getTrafficRequests(null, TRAFFIC_PAGE_SIZE)
      await applyPage(page, 'replace')
    } catch (cause) {
      error.value = messageOf(cause)
      throw cause
    } finally {
      loading.value = false
    }
  },

  async loadEarlier(): Promise<void> {
    if (loadingMore.value || !hasMore.value) return
    const tail = items.value[items.value.length - 1]
    const beforeId = tail ? Number(tail.id) : NaN
    if (!Number.isFinite(beforeId)) return
    loadingMore.value = true
    try {
      const page = await ipcApiService.getTrafficRequests(beforeId, TRAFFIC_PAGE_SIZE)
      await applyPage(page, 'append')
    } catch (cause) {
      error.value = messageOf(cause)
    } finally {
      loadingMore.value = false
    }
  },

  upsert(item: RequestItem): void {
    if (!item) return
    const id = String(item.id)
    const current = items.value
    // 已知 id：原地替换，不重建排序
    const existingIndex = current.findIndex((candidate) => String(candidate.id) === id)
    if (existingIndex !== -1) {
      current[existingIndex] = { ...current[existingIndex], ...item }
      return
    }
    // 新 id 且比当前表头更新（常见情况）：直接前置，免排序/去重
    const head = current[0]
    if (!head || compareIdDesc(item, head) < 0) {
      const prepended = [item, ...current]
      items.value = prepended.length > TRAFFIC_MAX_ENTRIES
        ? prepended.slice(0, TRAFFIC_MAX_ENTRIES)
        : prepended
    } else {
      items.value = mergeTrafficEntries(current, [item])
    }
    total.value += 1
  },

  applyResponse(response: any): void {
    const id = String(response?.request_id ?? response?.requestId ?? '')
    if (!id) return
    const index = items.value.findIndex((item) => String(item.id) === id)
    if (index === -1) return
    items.value[index] = applyResponseUpdate(items.value[index], response)
  },

  applyMetadata(data: any): void {
    const id = String(data?.id ?? '')
    if (!id) return
    const target = items.value.find((item) => String(item.id) === id)
    if (!target) return
    if (typeof data.note === 'string') target.note = data.note
    if (typeof data.color === 'string') target.color = data.color
  },

  find(id: string | number): RequestItem | undefined {
    return items.value.find((item) => String(item.id) === String(id))
  },

  async setRecording(enabled: boolean): Promise<void> {
    config.value = await ipcApiService.setTrafficRecording(enabled)
  },

  async saveConfig(next: TrafficConfig): Promise<void> {
    config.value = await ipcApiService.saveTrafficConfig(next)
  },

  /** 设置页保存分层配置后同步有效值（含录制开关）。 */
  syncConfig(next: TrafficConfig): void {
    config.value = next
  },

  async removeEntries(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    const removed = await ipcApiService.removeTrafficEntries(ids)
    const removedSet = new Set(ids.map(String))
    for (const id of removedSet) {
      pendingUpserts.delete(id)
      pendingResponses.delete(id)
    }
    items.value = items.value.filter((item) => !removedSet.has(String(item.id)))
    total.value = Math.max(0, total.value - (Number.isFinite(removed) ? removed : ids.length))
  },

  async clear(): Promise<void> {
    await ipcApiService.clearTraffic()
    cancelPendingFlush()
    items.value = []
    total.value = 0
    hasMore.value = false
  }
}
