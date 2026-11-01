import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { RequestItem } from '@/services/api'
import type { FilterConfig } from '@/composables/requestFilterTypes'
import { createDefaultFilterConfig } from './requestFilterConfig'
import { useRemoteRequestFilter } from './useRemoteRequestFilter'

const mocks = vi.hoisted(() => ({
  filterRequests: vi.fn(),
  cancelRequestFilter: vi.fn()
}))

vi.mock('@/services/api', () => ({ ipcApiService: mocks }))

type TestItem = RequestItem & { revision?: string }

function make(id: string, revision?: string): TestItem {
  return { id, ...(revision === undefined ? {} : { revision }) } as TestItem
}

function config(term = '', remote = true): FilterConfig {
  const value = createDefaultFilterConfig()
  value.inScopeOnly = remote
  value.advancedSearch.term = term
  return value
}

function result(operationId: string, ids: string[], matchedIds = ids) {
  return {
    operationId, matchedIds, failedIds: [], warnings: [], scopeRevision: 1, stats: {}
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function setup(items: TestItem[], filters = config()) {
  const candidates = ref(items)
  const filterConfig = ref(filters)
  const remote = useRemoteRequestFilter(candidates, filterConfig, {
    debounceMs: 10,
    getItemRevision: item => (item as TestItem).revision ?? ''
  })
  return { candidates, filterConfig, remote }
}

async function tick(runTimer = true) {
  await nextTick()
  if (runTimer) vi.advanceTimersByTime(20)
  await Promise.resolve()
  await Promise.resolve()
}

async function settle() {
  await Promise.resolve()
  await Promise.resolve()
}

describe('useRemoteRequestFilter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.filterRequests.mockReset()
    mocks.cancelRequestFilter.mockReset()
    mocks.cancelRequestFilter.mockResolvedValue(undefined)
    mocks.filterRequests.mockImplementation((operationId: string, ids: string[]) =>
      Promise.resolve(result(operationId, ids)))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('does no IPC for purely local filters and exposes all candidates', async () => {
    const { candidates, remote } = setup([make('a', '1')], config('', false))
    await tick()
    candidates.value = [make('a', '1'), make('b', '1')]
    await tick()

    expect(mocks.filterRequests).not.toHaveBeenCalled()
    expect([...remote.matchedIds.value]).toEqual(['a', 'b'])
    expect(remote.pending.value).toBe(false)
    expect(remote.unevaluatedCount.value).toBe(0)
    remote.destroy()
  })

  it('reuses matches when candidates narrow and evaluates only added IDs when they widen', async () => {
    const { candidates, remote } = setup([make('a', '1'), make('b', '1')])
    await tick()
    expect(mocks.filterRequests.mock.calls[0][1]).toEqual(['a', 'b'])

    candidates.value = [make('a', '1')]
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(1)
    expect([...remote.matchedIds.value]).toEqual(['a'])

    candidates.value = [make('a', '1'), make('c', '1'), make('d', '1')]
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
    expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['c', 'd'])
    expect([...remote.matchedIds.value]).toEqual(['a', 'c', 'd'])
    remote.destroy()
  })

  it('keeps remote cache when only local metadata conditions change', async () => {
    const { candidates, filterConfig, remote } = setup([make('a', '1'), make('b', '1')])
    await tick()
    filterConfig.value.host = 'example.com'
    candidates.value = [make('a', '1')]
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(1)

    filterConfig.value.host = ''
    candidates.value = [make('a', '1'), make('c', '1')]
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
    expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['c'])
    remote.destroy()
  })

  it('fails closed on revision changes and reevaluates only dirty items', async () => {
    const second = deferred<ReturnType<typeof result>>()
    mocks.filterRequests.mockImplementationOnce((operationId: string, ids: string[]) =>
      Promise.resolve(result(operationId, ids)))
    mocks.filterRequests.mockImplementationOnce(() => second.promise)
    const { candidates, remote } = setup([make('a', '1'), make('b', '1')])
    await tick()

    candidates.value = [make('a', '2'), make('b', '1')]
    await tick(false)
    expect([...remote.matchedIds.value]).toEqual(['b'])
    expect(remote.unevaluatedCount.value).toBe(1)
    await tick()
    expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['a'])
    expect([...remote.matchedIds.value]).toEqual(['b'])

    second.resolve(result(mocks.filterRequests.mock.calls[1][0], ['a']))
    await settle()
    expect([...remote.matchedIds.value]).toEqual(['a', 'b'])
    remote.destroy()
  })

  it.each(['note', 'responseBody', 'colorMark'] as const)(
    'detects %s changes with the default item fingerprint', async field => {
      const candidates = ref([make('a')])
      const remote = useRemoteRequestFilter(candidates, ref(config()), { debounceMs: 10 })
      await tick()
      candidates.value[0][field] = 'changed'
      await tick()
      expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
      expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['a'])
      remote.destroy()
    }
  )

  it('cancels superseded configurations and ignores out-of-order replies', async () => {
    const first = deferred<ReturnType<typeof result>>()
    const second = deferred<ReturnType<typeof result>>()
    mocks.filterRequests.mockReset()
    mocks.filterRequests.mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise)
    const { filterConfig, remote } = setup([make('a', '1')])
    await tick()
    const firstId = mocks.filterRequests.mock.calls[0][0]

    filterConfig.value = config('new configuration')
    await tick()
    const secondId = mocks.filterRequests.mock.calls[1][0]
    expect(mocks.cancelRequestFilter).toHaveBeenCalledWith(firstId)
    expect(secondId).not.toBe(firstId)
    expect(remote.updating.value).toBe(true)

    first.resolve(result(firstId, ['a']))
    await settle()
    expect(remote.matchedIds.value.size).toBe(0)
    second.resolve(result(secondId, ['a'], []))
    await settle()
    expect(remote.matchedIds.value.size).toBe(0)
    remote.destroy()
  })

  it('cancels in-flight work on reset and destroy', async () => {
    mocks.filterRequests.mockImplementation(() => new Promise(() => undefined))
    const { remote } = setup([make('a', '1')])
    await tick()
    const firstId = mocks.filterRequests.mock.calls[0][0]
    remote.reset()
    expect(mocks.cancelRequestFilter).toHaveBeenCalledWith(firstId)
    await tick()
    const secondId = mocks.filterRequests.mock.calls[1][0]
    remote.destroy()
    expect(mocks.cancelRequestFilter).toHaveBeenCalledWith(secondId)
    expect(remote.pending.value).toBe(false)
    expect(remote.matchedIds.value.size).toBe(0)
  })

  it('clears deleted cache entries and evaluates a reintroduced ID', async () => {
    const { candidates, remote } = setup([make('a', '1'), make('b', '1')])
    await tick()
    candidates.value = [make('b', '1')]
    remote.removeDeleted(['a'])
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(1)
    expect([...remote.matchedIds.value]).toEqual(['b'])

    candidates.value = [make('b', '1'), make('a', '1')]
    await tick()
    expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['a'])
    remote.destroy()
  })

  it('keeps failed IDs out of matches and retries only failures', async () => {
    mocks.filterRequests.mockImplementationOnce((operationId: string) => Promise.resolve({
      ...result(operationId, ['a', 'b', 'c'], ['a', 'b']),
      failedIds: ['b', 'c'], warnings: ['partial']
    }))
    const { remote } = setup([make('a', '1'), make('b', '1'), make('c', '1')])
    await tick()

    expect([...remote.matchedIds.value]).toEqual(['a'])
    expect([...remote.failedIds.value]).toEqual(['b', 'c'])
    expect(remote.failedCount.value).toBe(2)
    expect(remote.unevaluatedCount.value).toBe(0)
    expect(remote.warnings.value).toEqual(['partial'])

    remote.retry()
    await tick()
    expect(mocks.filterRequests.mock.calls[1][1]).toEqual(['b', 'c'])
    expect([...remote.matchedIds.value]).toEqual(['a', 'b', 'c'])
    remote.destroy()
  })

  it('marks rejected operations failed and supports recompute', async () => {
    mocks.filterRequests.mockRejectedValueOnce(new Error('backend unavailable'))
    const { remote } = setup([make('a', '1')])
    await tick()
    expect(remote.error.value).toBe('backend unavailable')
    expect(remote.matchedIds.value.size).toBe(0)
    expect(remote.failedCount.value).toBe(1)

    remote.recompute()
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
    expect(remote.error.value).toBeNull()
    expect([...remote.matchedIds.value]).toEqual(['a'])
    remote.destroy()
  })

  it('projects only the active mode and passes through when scripts are disabled', async () => {
    const initial = config('settings-search')
    initial.script = { enabled: true, source: 'return false' }
    const { filterConfig, remote } = setup([make('a', '1')], initial)
    await tick()
    expect(mocks.filterRequests.mock.calls[0][2].script.enabled).toBe(false)
    expect(mocks.filterRequests.mock.calls[0][2].inScopeOnly).toBe(true)

    filterConfig.value.advancedMode = 'script'
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
    expect(mocks.filterRequests.mock.calls[1][2].inScopeOnly).toBe(false)
    expect(mocks.filterRequests.mock.calls[1][2].advancedSearch.term).toBe('')
    expect(mocks.filterRequests.mock.calls[1][2].script.enabled).toBe(true)

    filterConfig.value.script.enabled = false
    await tick()
    expect(mocks.filterRequests).toHaveBeenCalledTimes(2)
    expect([...remote.matchedIds.value]).toEqual(['a'])
    remote.destroy()
  })
})
