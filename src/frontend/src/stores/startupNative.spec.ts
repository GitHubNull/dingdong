// @vitest-environment happy-dom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
const mocks = vi.hoisted(() => ({
  notifyStartupInitState: vi.fn(), getStartupInitState: vi.fn(), listenStartupFinished: vi.fn(),
  playStartupBgm: vi.fn(), playStartupCompleteSound: vi.fn()
}))
vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: mocks }))
vi.mock('@/services/audio/startupBgm', () => ({
  STARTUP_ANIMATION_MAX_DURATION_MS: 30000,
  STARTUP_ANIMATION_STYLES: [{ id: 'modern', durationMs: 15000, bpm: 116 }],
  playStartupBgm: mocks.playStartupBgm, playStartupCompleteSound: mocks.playStartupCompleteSound
}))
vi.mock('@/stores/startupSound', () => ({ startupSoundStore: { stop: vi.fn(), tryAutoPlay: vi.fn() } }))
import { startupAnimationStore as store } from './startupAnimation'
import { startNativeBackgroundBoot } from './startupNative'
import type { StartupCompletion } from '@/services/api/startupTypes'

let completed: (payload: StartupCompletion) => void
let stop: (() => void) | undefined
const off = vi.fn()
const audioStop = vi.fn()
const playback = { done: Promise.resolve(), stop: audioStop, setMuted: vi.fn() }

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  store.resetForTests()
  mocks.notifyStartupInitState.mockResolvedValue(undefined)
  mocks.listenStartupFinished.mockImplementation(async (callback) => { completed = callback; return off })
  mocks.getStartupInitState.mockResolvedValue({ progress: 100, done: true, finished: false, completion: null })
  mocks.playStartupBgm.mockResolvedValue(playback)
  mocks.playStartupCompleteSound.mockResolvedValue(playback)
})
afterEach(() => { stop?.(); store.resetForTests(); vi.useRealTimers() })

describe('native splash handoff', () => {
  it('runs real initialization without displaying a duplicate overlay or BGM', async () => {
    const run = vi.fn(async () => {})
    const onEnter = vi.fn()
    stop = startNativeBackgroundBoot([{ id: 'project', run }], onEnter)
    await vi.advanceTimersByTimeAsync(0)
    expect(run).toHaveBeenCalledTimes(1)
    expect(store.initDone.value).toBe(true)
    expect(store.visible.value).toBe(false)
    expect(mocks.playStartupBgm).not.toHaveBeenCalled()
    expect(mocks.notifyStartupInitState).toHaveBeenLastCalledWith({ progress: 100, currentTaskId: null, done: true })
    expect(onEnter).not.toHaveBeenCalled()
    completed({ style: 'modern', muted: false })
    await vi.advanceTimersByTimeAsync(0)
    expect(onEnter).toHaveBeenCalledTimes(1)
    expect(mocks.playStartupCompleteSound).toHaveBeenCalledTimes(1)
    completed({ style: 'modern', muted: false })
    expect(mocks.playStartupCompleteSound).toHaveBeenCalledTimes(1)
  })
  it('respects mute when the finished event is recovered from a retained snapshot', async () => {
    mocks.getStartupInitState.mockResolvedValue({ progress: 100, done: true, finished: true, completion: { style: 'modern', muted: true } })
    const onEnter = vi.fn()
    stop = startNativeBackgroundBoot([], onEnter)
    await vi.advanceTimersByTimeAsync(0)
    expect(onEnter).toHaveBeenCalledTimes(1)
    expect(mocks.playStartupCompleteSound).not.toHaveBeenCalled()
  })
  it('keeps initialization live when splash is skipped early and enters only after readiness', async () => {
    let resolve!: () => void
    const gate = new Promise<void>((r) => { resolve = r })
    const onEnter = vi.fn()
    stop = startNativeBackgroundBoot([{ id: 'project', run: () => gate }], onEnter)
    await vi.advanceTimersByTimeAsync(0)
    completed({ style: 'modern', muted: true })
    expect(onEnter).not.toHaveBeenCalled()
    resolve()
    await vi.advanceTimersByTimeAsync(0)
    expect(onEnter).toHaveBeenCalledTimes(1)
  })
  it('uses real remote progress, ignores stale snapshots and delegates completion audio', async () => {
    const finished = vi.fn()
    store.startWindowBoot('modern', finished)
    store.applyWindowInit({ progress: 80, currentTaskId: 'plugins', done: false })
    store.applyWindowInit({ progress: 0, currentTaskId: null, done: false })
    expect(store.initProgress.value).toBe(80)
    store.requestSkip()
    expect(store.phase.value).toBe('waitingInit')
    store.applyWindowInit({ progress: 100, currentTaskId: null, done: true })
    await vi.advanceTimersByTimeAsync(500)
    expect(finished).toHaveBeenCalledTimes(1)
    expect(mocks.playStartupCompleteSound).not.toHaveBeenCalled()
  })
  it('cleans up listeners and ignores completion after disposal', async () => {
    const onEnter = vi.fn()
    stop = startNativeBackgroundBoot([], onEnter)
    await vi.advanceTimersByTimeAsync(0)
    stop()
    completed({ style: 'modern', muted: false })
    expect(off).toHaveBeenCalledTimes(1)
    expect(onEnter).not.toHaveBeenCalled()
    expect(mocks.playStartupCompleteSound).not.toHaveBeenCalled()
  })
})
