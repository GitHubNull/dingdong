// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const audioMocks = vi.hoisted(() => ({
  playStartupBgm: vi.fn(),
  playStartupCompleteSound: vi.fn()
}))
const soundMocks = vi.hoisted(() => ({
  tryAutoPlay: vi.fn(),
  stop: vi.fn()
}))

vi.mock('@/services/audio/startupBgm', () => ({
  STARTUP_ANIMATION_MAX_DURATION_MS: 30_000,
  STARTUP_ANIMATION_STYLES: [
    { id: 'modern', durationMs: 15_000, bpm: 116 },
    { id: 'elegant', durationMs: 15_500, bpm: 76 },
    { id: 'playful', durationMs: 14_500, bpm: 132 }
  ],
  playStartupBgm: audioMocks.playStartupBgm,
  playStartupCompleteSound: audioMocks.playStartupCompleteSound
}))
vi.mock('@/stores/startupSound', () => ({
  startupSoundStore: soundMocks
}))

import { startupAnimationStore, type StartupBootstrapTaskDef } from './startupAnimation'

function createControllableBgm() {
  let resolveDone!: () => void
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
  })
  const stop = vi.fn(async () => {
    resolveDone()
  })
  const setMuted = vi.fn()
  return { playback: { done, stop, setMuted }, resolveDone, stop, setMuted }
}

describe('stores/startupAnimation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    startupAnimationStore.resetForTests()
    audioMocks.playStartupCompleteSound.mockImplementation(async () => {
      const handle = createControllableBgm()
      handle.resolveDone()
      return handle.playback
    })
  })

  afterEach(() => {
    startupAnimationStore.resetForTests()
    vi.useRealTimers()
  })

  it('runs background init tasks in parallel during cold boot and plays matched completion chime', async () => {
    const bgm = createControllableBgm()
    audioMocks.playStartupBgm.mockResolvedValue(bgm.playback)
    startupAnimationStore.configure({ enabled: true, style: 'elegant' })

    let taskRan = false
    const onEnter = vi.fn()
    const tasks: StartupBootstrapTaskDef[] = [
      {
        id: 'project',
        run: async () => {
          taskRan = true
        }
      },
      { id: 'proxy', run: async () => {} }
    ]

    const bootPromise = startupAnimationStore.startColdBoot(tasks, onEnter)
    expect(startupAnimationStore.visible.value).toBe(true)
    expect(startupAnimationStore.activeStyle.value).toBe('elegant')
    expect(audioMocks.playStartupBgm).toHaveBeenCalledWith('elegant')

    await vi.advanceTimersByTimeAsync(15_600)
    expect(taskRan).toBe(true)
    expect(startupAnimationStore.initDone.value).toBe(true)

    await vi.advanceTimersByTimeAsync(500)
    await bootPromise

    expect(startupAnimationStore.visible.value).toBe(false)
    expect(audioMocks.playStartupCompleteSound).toHaveBeenCalledWith('elegant')
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it('allows immediate skip once init tasks finish and fades out BGM cleanly', async () => {
    const bgm = createControllableBgm()
    audioMocks.playStartupBgm.mockResolvedValue(bgm.playback)
    startupAnimationStore.configure({ enabled: true, style: 'playful' })

    const onEnter = vi.fn()
    const bootPromise = startupAnimationStore.startColdBoot(
      [{ id: 'project', run: async () => {} }],
      onEnter
    )

    // 让并发初始化任务先完成
    await vi.advanceTimersByTimeAsync(10)
    expect(startupAnimationStore.initDone.value).toBe(true)

    // 用户提前跳过
    startupAnimationStore.requestSkip()
    await vi.advanceTimersByTimeAsync(500)
    await bootPromise

    expect(bgm.stop).toHaveBeenCalled()
    expect(audioMocks.playStartupCompleteSound).toHaveBeenCalledWith('playful')
    expect(startupAnimationStore.visible.value).toBe(false)
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it('enters waitingInit phase if skipped before background init finishes', async () => {
    const bgm = createControllableBgm()
    audioMocks.playStartupBgm.mockResolvedValue(bgm.playback)
    startupAnimationStore.configure({ enabled: true, style: 'modern' })

    let finishInit!: () => void
    const initGate = new Promise<void>((resolve) => {
      finishInit = resolve
    })
    const onEnter = vi.fn()
    const bootPromise = startupAnimationStore.startColdBoot(
      [{ id: 'project', run: () => initGate }],
      onEnter
    )

    startupAnimationStore.requestSkip()
    expect(startupAnimationStore.phase.value).toBe('waitingInit')
    expect(startupAnimationStore.visible.value).toBe(true)

    finishInit()
    await vi.advanceTimersByTimeAsync(600)
    await bootPromise

    expect(startupAnimationStore.visible.value).toBe(false)
    expect(audioMocks.playStartupCompleteSound).toHaveBeenCalledWith('modern')
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it('skips splash when disabled while still executing all background init tasks', async () => {
    startupAnimationStore.configure({ enabled: false, style: 'modern' })
    const ran = vi.fn(async () => {})
    const onEnter = vi.fn()

    await startupAnimationStore.startColdBoot([{ id: 'project', run: ran }], onEnter)

    expect(ran).toHaveBeenCalledTimes(1)
    expect(startupAnimationStore.visible.value).toBe(false)
    expect(audioMocks.playStartupBgm).not.toHaveBeenCalled()
    expect(audioMocks.playStartupCompleteSound).not.toHaveBeenCalled()
    expect(soundMocks.tryAutoPlay).toHaveBeenCalledTimes(1)
    expect(onEnter).toHaveBeenCalledTimes(1)
  })

  it('supports settings preview mode without mutating configured style and skips via requestSkip', async () => {
    const bgm = createControllableBgm()
    audioMocks.playStartupBgm.mockResolvedValue(bgm.playback)
    startupAnimationStore.configure({ enabled: false, style: 'modern' })

    startupAnimationStore.preview('playful')
    expect(startupAnimationStore.visible.value).toBe(true)
    expect(startupAnimationStore.isPreview.value).toBe(true)
    expect(startupAnimationStore.activeStyle.value).toBe('playful')
    expect(startupAnimationStore.settings.style).toBe('modern')

    await vi.advanceTimersByTimeAsync(0)
    startupAnimationStore.toggleMute()
    expect(bgm.setMuted).toHaveBeenCalledWith(true)
    startupAnimationStore.toggleMute()
    expect(bgm.setMuted).toHaveBeenCalledWith(false)

    startupAnimationStore.requestSkip()
    await vi.advanceTimersByTimeAsync(500)
    expect(startupAnimationStore.visible.value).toBe(false)
    expect(audioMocks.playStartupCompleteSound).toHaveBeenCalledWith('playful')
  })
})
