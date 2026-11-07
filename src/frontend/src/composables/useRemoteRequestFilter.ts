import {
  computed, getCurrentScope, onScopeDispose, ref, watch,
  type Ref, type WatchSource
} from 'vue'
import { ipcApiService } from '@/services/api'
import type { RequestItem } from '@/services/api'
import type { FilterConfig } from '@/composables/requestFilterTypes'
import { hasRemoteFilter, projectEffectiveFilterConfig, remoteFilterSignature } from './requestFilterConfig'

export type RemoteFilterRevision = string | number
export type RemoteFilterRequest = RequestItem & { revision?: RemoteFilterRevision }
type Source<T> = Ref<T> | WatchSource<T>

function read<T>(source: Source<T>): T {
  return typeof source === 'function' ? source() : source.value
}

export interface RemoteFilterResult {
  operationId: string
  matchedIds: string[]
  failedIds: string[]
  warnings: string[]
  scopeRevision: number
  stats: unknown
}

interface RemoteFilterApi {
  filterRequests(operationId: string, ids: string[], config: FilterConfig): Promise<RemoteFilterResult>
  cancelRequestFilter(operationId: string): Promise<unknown>
}

export interface UseRemoteRequestFilterOptions {
  debounceMs?: number
  getItemRevision?: (item: RemoteFilterRequest) => RemoteFilterRevision
}

interface CacheEntry {
  revision: RemoteFilterRevision
  matched: boolean
}

interface ActiveOperation {
  id: string
  configVersion: number
  revisions: Map<string, RemoteFilterRevision>
}

const api = ipcApiService as unknown as RemoteFilterApi
let operationSequence = 0

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function defaultRevision(item: RemoteFilterRequest): RemoteFilterRevision {
  return item.revision ?? JSON.stringify(item)
}

/**
 * 对已通过本地条件的候选请求叠加远程过滤。匹配与失败都按 item revision 缓存；
 * 未求值、已变化或失败的 ID 始终从 matchedIds 中排除（fail closed）。
 */
export function useRemoteRequestFilter(
  candidateSource: Source<RemoteFilterRequest[]>,
  configSource: Source<FilterConfig>,
  options: UseRemoteRequestFilterOptions = {}
) {
  const debounceMs = options.debounceMs ?? 150
  const getRevision = options.getItemRevision ?? defaultRevision
  const matchedIds = ref<Set<string>>(new Set())
  const failedIds = ref<Set<string>>(new Set())
  const unevaluatedCount = ref(0)
  const failedCount = computed(() => failedIds.value.size)
  const pendingCount = ref(0)
  const pending = ref(false)
  const updating = ref(false)
  const warnings = ref<string[]>([])
  const error = ref<string | null>(null)
  const stats = ref<unknown>(null)
  const scopeRevision = ref<number | null>(null)

  let candidates = new Map<string, RemoteFilterRevision>()
  const cache = new Map<string, CacheEntry>()
  const failures = new Map<string, RemoteFilterRevision>()
  let active: ActiveOperation | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let configVersion = 0
  let destroyed = false

  const currentConfig = () => read(configSource)
  const remoteEnabled = () => hasRemoteFilter(currentConfig())

  function publish() {
    if (!remoteEnabled()) {
      matchedIds.value = new Set(candidates.keys())
      failedIds.value = new Set()
      unevaluatedCount.value = 0
      pendingCount.value = 0
      return
    }
    const matched = new Set<string>()
    const failed = new Set<string>()
    let unevaluated = 0
    for (const [id, revision] of candidates) {
      const entry = cache.get(id)
      if (entry?.revision === revision) {
        if (entry.matched) matched.add(id)
      } else if (failures.get(id) === revision) {
        failed.add(id)
      } else {
        unevaluated += 1
      }
    }
    matchedIds.value = matched
    failedIds.value = failed
    unevaluatedCount.value = unevaluated
    pendingCount.value = unevaluated
  }

  function syncCandidates(): boolean {
    const next = new Map<string, RemoteFilterRevision>()
    for (const item of read(candidateSource)) next.set(String(item.id), getRevision(item))
    let changed = next.size !== candidates.size
    for (const [id, revision] of next) {
      if (candidates.get(id) !== revision) changed = true
      if (cache.get(id)?.revision !== revision) cache.delete(id)
      if (failures.has(id) && failures.get(id) !== revision) failures.delete(id)
    }
    for (const id of candidates.keys()) {
      if (!next.has(id)) {
        cache.delete(id)
        failures.delete(id)
        changed = true
      }
    }
    candidates = next
    publish()
    return changed
  }

  function idsToEvaluate(): string[] {
    if (!remoteEnabled()) return []
    const ids: string[] = []
    for (const [id, revision] of candidates) {
      if (cache.get(id)?.revision === revision) continue
      if (failures.get(id) === revision) continue
      ids.push(id)
    }
    return ids
  }

  function cancelActive() {
    if (!active) return
    const operationId = active.id
    active = null
    updating.value = false
    void api.cancelRequestFilter(operationId).catch(() => undefined)
  }

  function clearTimer() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function schedule(delay = debounceMs) {
    clearTimer()
    const ids = idsToEvaluate()
    pending.value = ids.length > 0
    if (ids.length === 0 || destroyed) return
    timer = setTimeout(() => {
      timer = null
      void run()
    }, delay)
  }

  async function run() {
    if (destroyed) return
    const ids = idsToEvaluate()
    if (ids.length === 0) {
      pending.value = false
      return
    }
    const revisions = new Map(ids.map(id => [id, candidates.get(id)!]))
    const operation: ActiveOperation = {
      id: `remote-filter-${++operationSequence}`,
      configVersion,
      revisions
    }
    const config = projectEffectiveFilterConfig(currentConfig())
    active = operation
    pending.value = true
    updating.value = true
    error.value = null
    warnings.value = []
    const isCurrent = () => !destroyed && active?.id === operation.id &&
      configVersion === operation.configVersion

    try {
      const result = await api.filterRequests(operation.id, ids, config)
      if (!isCurrent() || result.operationId !== operation.id) return
      const matched = new Set(result.matchedIds.map(String))
      const failed = new Set(result.failedIds.map(String))
      for (const id of ids) {
        const revision = operation.revisions.get(id)!
        if (candidates.get(id) !== revision) continue
        if (failed.has(id)) {
          cache.delete(id)
          failures.set(id, revision)
        } else {
          failures.delete(id)
          cache.set(id, { revision, matched: matched.has(id) })
        }
      }
      warnings.value = [...result.warnings]
      stats.value = result.stats
      scopeRevision.value = result.scopeRevision
    } catch (cause) {
      if (!isCurrent()) return
      error.value = errorMessage(cause)
      for (const id of ids) {
        const revision = operation.revisions.get(id)!
        if (candidates.get(id) !== revision) continue
        cache.delete(id)
        failures.set(id, revision)
      }
    } finally {
      if (isCurrent()) {
        active = null
        pending.value = false
        updating.value = false
        publish()
      }
    }
  }

  function onCandidatesChange() {
    if (destroyed || !syncCandidates()) return
    cancelActive()
    schedule()
  }

  function onConfigChange() {
    if (destroyed) return
    configVersion += 1
    clearTimer()
    cancelActive()
    cache.clear()
    failures.clear()
    warnings.value = []
    error.value = null
    stats.value = null
    scopeRevision.value = null
    syncCandidates()
    schedule()
  }

  function invalidate(ids?: Iterable<string | number>) {
    if (destroyed) return
    const selected = ids ? new Set(Array.from(ids, String)) : null
    for (const id of candidates.keys()) {
      if (!selected || selected.has(id)) {
        cache.delete(id)
        failures.delete(id)
      }
    }
    cancelActive()
    publish()
    schedule()
  }

  function retry() {
    if (destroyed) return
    failures.clear()
    cancelActive()
    publish()
    schedule(0)
  }

  function recompute() {
    invalidate()
  }

  function removeDeleted(ids: Iterable<string | number>) {
    if (destroyed) return
    for (const rawId of ids) {
      const id = String(rawId)
      candidates.delete(id)
      cache.delete(id)
      failures.delete(id)
    }
    cancelActive()
    publish()
    schedule()
  }

  function reset() {
    if (destroyed) return
    configVersion += 1
    clearTimer()
    cancelActive()
    cache.clear()
    failures.clear()
    warnings.value = []
    error.value = null
    stats.value = null
    scopeRevision.value = null
    syncCandidates()
    schedule()
  }

  function destroy() {
    if (destroyed) return
    destroyed = true
    configVersion += 1
    clearTimer()
    cancelActive()
    stopCandidates()
    stopConfig()
    candidates.clear()
    cache.clear()
    failures.clear()
    matchedIds.value = new Set()
    failedIds.value = new Set()
    unevaluatedCount.value = 0
    pendingCount.value = 0
    pending.value = false
  }

  const stopCandidates = watch(candidateSource, onCandidatesChange, { deep: true, immediate: true })
  const stopConfig = watch(() => remoteFilterSignature(currentConfig()), onConfigChange)
  if (getCurrentScope()) onScopeDispose(destroy)

  return {
    matchedIds, failedIds, pending, updating, pendingCount,
    unevaluatedCount, failedCount, warnings, error, stats, scopeRevision,
    retry, invalidate, recompute, removeDeleted, reset, destroy
  }
}
