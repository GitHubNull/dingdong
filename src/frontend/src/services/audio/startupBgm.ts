/** 纯 Web Audio 实时合成的启动动画 BGM 与专属启动成功单音引擎。 */

import { STARTUP_COMPLETE_CHIMES } from './startupBgmChimes'
import { STARTUP_BGM_SCORES } from './startupBgmScores'
import type {
  StartupAnimationStyle,
  StartupBgmPlayback,
  SynthNote
} from './startupBgmTypes'

export { STARTUP_ANIMATION_STYLES } from './startupBgmChimes'
export { STARTUP_ANIMATION_MAX_DURATION_MS } from './startupBgmTypes'
export type {
  StartupAnimationStyle,
  StartupAnimationStyleMeta,
  StartupBgmPlayback
} from './startupBgmTypes'

const MIN_GAIN = 0.0001
const STOP_MARGIN_SEC = 0.05
const CLEANUP_MARGIN_MS = 100

function describeCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function createAudioContext(): AudioContext {
  try {
    return new AudioContext()
  } catch (error) {
    throw new Error(`AudioContext 创建失败：${describeCause(error)}`)
  }
}

interface ManagedGraph {
  ctx: AudioContext
  master: GainNode
  bus: AudioNode
  baseMasterGain: number
  oscillators: OscillatorNode[]
  nodes: AudioNode[]
  handle: StartupBgmPlayback
  scheduleCleanup(delayMs: number): void
  cleanupNow(): void
}

async function createManagedGraph(
  masterGain: number,
  busLowpassHz?: number
): Promise<ManagedGraph> {
  const ctx = createAudioContext()
  const oscillators: OscillatorNode[] = []
  const nodes: AudioNode[] = []
  let cleaned = false
  let fading = false
  let muted = false
  let cleanupTimer = 0
  let resolveDone: () => void = () => {}
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve
  })

  const cleanupNow = (): void => {
    if (cleaned) return
    cleaned = true
    if (cleanupTimer !== 0) {
      window.clearTimeout(cleanupTimer)
      cleanupTimer = 0
    }
    for (const osc of oscillators) {
      try {
        osc.stop()
      } catch {
        // 已停止的 oscillator 忽略
      }
      try {
        osc.disconnect()
      } catch {
        // 已断开忽略
      }
    }
    for (const node of nodes) {
      try {
        node.disconnect()
      } catch {
        // 已断开忽略
      }
    }
    if (ctx.state !== 'closed') {
      void ctx.close().catch(() => {})
    }
    resolveDone()
  }

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
    const master = ctx.createGain()
    master.gain.value = masterGain
    master.connect(ctx.destination)
    nodes.push(master)

    let bus: AudioNode = master
    if (busLowpassHz !== undefined) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = busLowpassHz
      filter.connect(master)
      nodes.push(filter)
      bus = filter
    }

    const scheduleCleanup = (delayMs: number): void => {
      if (cleaned) return
      if (cleanupTimer !== 0) window.clearTimeout(cleanupTimer)
      cleanupTimer = window.setTimeout(cleanupNow, Math.max(0, delayMs))
    }

    const stop = (fadeMs = 0): void => {
      if (cleaned) return
      if (fadeMs <= 0 || fading) {
        cleanupNow()
        return
      }
      fading = true
      const now = ctx.currentTime
      const fadeSec = fadeMs / 1000
      try {
        const currentVal = Math.max(MIN_GAIN, master.gain.value)
        master.gain.setValueAtTime(currentVal, now)
        master.gain.exponentialRampToValueAtTime(MIN_GAIN, now + fadeSec)
      } catch {
        cleanupNow()
        return
      }
      scheduleCleanup(fadeMs + 30)
    }

    const setMuted = (nextMuted: boolean): void => {
      if (cleaned || fading) return
      muted = nextMuted
      const target = muted ? MIN_GAIN : masterGain
      try {
        master.gain.setValueAtTime(Math.max(MIN_GAIN, master.gain.value), ctx.currentTime)
        master.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.04)
      } catch {
        master.gain.value = muted ? 0 : masterGain
      }
    }

    return {
      ctx,
      master,
      bus,
      baseMasterGain: masterGain,
      oscillators,
      nodes,
      handle: { done, stop, setMuted },
      scheduleCleanup,
      cleanupNow
    }
  } catch (error) {
    cleanupNow()
    throw error
  }
}

function scheduleSynthNote(graph: ManagedGraph, origin: number, note: SynthNote): void {
  const { ctx, bus, oscillators, nodes } = graph
  const t0 = origin + note.at
  const tEnd = t0 + note.duration
  const tStop = tEnd + note.release + STOP_MARGIN_SEC

  const env = ctx.createGain()
  const peak = Math.max(MIN_GAIN, note.gain)
  env.gain.setValueAtTime(MIN_GAIN, t0)
  env.gain.linearRampToValueAtTime(peak, t0 + Math.max(0.005, note.attack))
  env.gain.setValueAtTime(peak, Math.max(t0 + note.attack, tEnd - 0.01))
  env.gain.exponentialRampToValueAtTime(MIN_GAIN, tEnd + Math.max(0.02, note.release))
  nodes.push(env)

  let target: AudioNode = bus
  if (note.filterHz !== undefined) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = note.filterHz
    filter.connect(bus)
    nodes.push(filter)
    target = filter
  }
  env.connect(target)

  const detunes = note.detuneCents ? [-note.detuneCents, note.detuneCents] : [0]
  for (const cents of detunes) {
    const osc = ctx.createOscillator()
    osc.type = note.wave
    const startFreq = note.freq * Math.pow(2, cents / 1200)
    osc.frequency.value = startFreq
    if (note.slideToFreq !== undefined && typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
      const slideEnd = t0 + (note.slideSec ?? Math.min(0.12, note.duration * 0.5))
      osc.frequency.setValueAtTime(startFreq, t0)
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, note.slideToFreq * Math.pow(2, cents / 1200)),
        slideEnd
      )
    }
    osc.connect(env)
    osc.start(t0)
    osc.stop(tStop)
    oscillators.push(osc)
  }
}

/** 播放与指定启动动画风格匹配的完整实时合成 BGM。 */
export async function playStartupBgm(style: StartupAnimationStyle): Promise<StartupBgmPlayback> {
  const score = STARTUP_BGM_SCORES[style]
  let graph: ManagedGraph
  try {
    graph = await createManagedGraph(score.masterGain, score.busLowpassHz)
  } catch (error) {
    throw new Error(`启动动画 BGM 播放失败：${describeCause(error)}`)
  }
  try {
    const origin = graph.ctx.currentTime + 0.02
    for (const note of score.notes) {
      scheduleSynthNote(graph, origin, note)
    }
    graph.scheduleCleanup(score.durationSec * 1000 + CLEANUP_MARGIN_MS)
    return graph.handle
  } catch (error) {
    graph.cleanupNow()
    throw new Error(`启动动画 BGM 播放失败：${describeCause(error)}`)
  }
}

/** 播放指定启动动画风格专属的“启动完成 / 启动成功”单独一声提示音。 */
export async function playStartupCompleteSound(
  style: StartupAnimationStyle
): Promise<StartupBgmPlayback> {
  const chime = STARTUP_COMPLETE_CHIMES[style]
  let graph: ManagedGraph
  try {
    graph = await createManagedGraph(chime.masterGain, chime.lowpassHz)
  } catch (error) {
    throw new Error(`启动成功提示音播放失败：${describeCause(error)}`)
  }
  try {
    const t0 = graph.ctx.currentTime + 0.01
    const weightSum = chime.partials.reduce((sum, p) => sum + p.weight, 0) || 1
    for (const partial of chime.partials) {
      const osc = graph.ctx.createOscillator()
      osc.type = partial.wave ?? 'sine'
      const targetFreq = chime.baseFreq * partial.ratio
      if (
        partial.slideFromRatio !== undefined &&
        typeof osc.frequency.exponentialRampToValueAtTime === 'function'
      ) {
        const fromFreq = Math.max(20, chime.baseFreq * partial.slideFromRatio)
        osc.frequency.value = fromFreq
        osc.frequency.setValueAtTime(fromFreq, t0)
        osc.frequency.exponentialRampToValueAtTime(
          targetFreq,
          t0 + (partial.slideSec ?? 0.06)
        )
      } else {
        osc.frequency.value = targetFreq
      }

      const env = graph.ctx.createGain()
      const peak = partial.weight / weightSum
      env.gain.setValueAtTime(MIN_GAIN, t0)
      env.gain.linearRampToValueAtTime(peak, t0 + chime.attackSec)
      env.gain.exponentialRampToValueAtTime(MIN_GAIN, t0 + chime.decaySec)

      osc.connect(env)
      env.connect(graph.bus)
      osc.start(t0)
      osc.stop(t0 + chime.decaySec + STOP_MARGIN_SEC)
      graph.oscillators.push(osc)
      graph.nodes.push(env)
    }
    graph.scheduleCleanup(chime.durationSec * 1000 + CLEANUP_MARGIN_MS)
    return graph.handle
  } catch (error) {
    graph.cleanupNow()
    throw new Error(`启动成功提示音播放失败：${describeCause(error)}`)
  }
}
