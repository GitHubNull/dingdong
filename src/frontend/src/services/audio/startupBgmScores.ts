import {
  midiToHz,
  type StartupAnimationStyle,
  type StyleScoreSpec,
  type SynthNote
} from './startupBgmTypes'

function buildModernScore(): StyleScoreSpec {
  const bpm = 116
  const beat = 60 / bpm
  const step = beat / 2
  const notes: SynthNote[] = []

  // 和弦进行（每小节 4 拍，共 7 小节 ≈ 14.5s）：Dm9 -> Bbmaj7 -> Gm9 -> Asus4 -> Dm9 -> C6/9 -> D5
  const chords: readonly (readonly number[])[] = [
    [50, 57, 60, 64, 69],
    [46, 53, 57, 62, 65],
    [43, 50, 53, 57, 62],
    [45, 52, 57, 62, 64],
    [50, 57, 60, 64, 69],
    [48, 55, 62, 64, 69],
    [50, 57, 62, 69]
  ]
  const bassRoots = [38, 34, 31, 33, 38, 36, 38]

  chords.forEach((chord, bar) => {
    const barStart = bar * 4 * beat
    const isEnding = bar === chords.length - 1
    const padDur = isEnding ? 3.2 * beat : 3.9 * beat
    // 宽广未来感 Pad
    for (const midi of chord) {
      notes.push({
        at: barStart,
        duration: padDur,
        freq: midiToHz(midi),
        wave: 'sawtooth',
        gain: isEnding ? 0.055 : 0.048,
        attack: bar === 0 ? 0.45 : 0.22,
        release: isEnding ? 0.95 : 0.45,
        filterHz: 780 + bar * 170,
        detuneCents: 7
      })
    }
    // 脉冲低音线（第 1 小节后半起势，收尾留白）
    const rootHz = midiToHz(bassRoots[bar])
    if (!isEnding) {
      const startStep = bar === 0 ? 4 : 0
      for (let s = startStep; s < 8; s += 1) {
        notes.push({
          at: barStart + s * step,
          duration: step * 0.72,
          freq: rootHz,
          wave: 'sawtooth',
          gain: s % 2 === 0 ? 0.14 : 0.09,
          attack: 0.015,
          release: 0.14,
          filterHz: 340 + bar * 45
        })
      }
    } else {
      notes.push({
        at: barStart,
        duration: 2.8 * beat,
        freq: rootHz,
        wave: 'triangle',
        gain: 0.15,
        attack: 0.04,
        release: 0.9,
        filterHz: 420
      })
    }
    // 科技琶音（第 2–6 小节推进能量）
    if (bar >= 1 && bar <= 5) {
      const arpSeq = [0, 2, 3, 4, 3, 2, 4, 1]
      arpSeq.forEach((idx, s) => {
        const midi = chord[idx % chord.length] + 12
        notes.push({
          at: barStart + s * step,
          duration: step * 0.68,
          freq: midiToHz(midi),
          wave: 'triangle',
          gain: 0.075,
          attack: 0.012,
          release: 0.18,
          filterHz: 1800 + bar * 260
        })
      })
    }
  })

  // 高音清脆主题动机（第 3、5 小节高光点亮）
  const leadPhrase: readonly [number, number, number][] = [
    [8.0, 74, 0.7], [8.75, 76, 0.7], [9.5, 79, 1.1], [10.75, 76, 0.8],
    [12.0, 74, 0.7], [12.75, 81, 1.3], [14.25, 79, 0.9], [15.25, 76, 1.4],
    [16.0, 74, 0.8], [17.0, 76, 0.8], [18.0, 81, 1.4], [19.5, 86, 1.8],
    [24.0, 86, 2.4]
  ]
  for (const [beatPos, midi, durBeats] of leadPhrase) {
    notes.push({
      at: beatPos * beat,
      duration: durBeats * beat,
      freq: midiToHz(midi),
      wave: 'sine',
      gain: 0.11,
      attack: 0.02,
      release: 0.45
    })
  }

  // 开场能量扫频
  notes.push({
    at: 0.05,
    duration: 1.4,
    freq: midiToHz(50),
    slideToFreq: midiToHz(74),
    slideSec: 1.15,
    wave: 'sine',
    gain: 0.085,
    attack: 0.15,
    release: 0.4
  })

  return {
    id: 'modern',
    durationSec: 15.0,
    bpm,
    masterGain: 0.36,
    busLowpassHz: 4600,
    notes
  }
}

function buildElegantScore(): StyleScoreSpec {
  const bpm = 76
  const beat = 60 / bpm
  const notes: SynthNote[] = []

  // G 大调室内乐和声进行（每小节 4 拍，共 5 小节 ≈ 15.5s）
  const chords: readonly (readonly number[])[] = [
    [55, 62, 66, 69, 71], // Gmaj9
    [52, 59, 62, 66, 69], // Em9
    [48, 55, 59, 62, 64], // Cmaj9
    [50, 57, 60, 66, 69], // D13
    [55, 62, 66, 71, 74]  // Gmaj9 归宿
  ]
  const celloRoots = [43, 40, 36, 38, 43]

  chords.forEach((chord, bar) => {
    const barStart = bar * 4 * beat
    const isEnding = bar === chords.length - 1
    // 大提琴低音长音
    notes.push({
      at: barStart,
      duration: (isEnding ? 3.5 : 3.9) * beat,
      freq: midiToHz(celloRoots[bar]),
      wave: 'triangle',
      gain: 0.14,
      attack: 0.32,
      release: isEnding ? 1.1 : 0.65,
      filterHz: 520
    })
    // 丝绒暖弦 Pad
    for (const midi of chord.slice(0, 4)) {
      notes.push({
        at: barStart + 0.08,
        duration: (isEnding ? 3.3 : 3.8) * beat,
        freq: midiToHz(midi),
        wave: 'sine',
        gain: 0.052,
        attack: 0.48,
        release: isEnding ? 1.15 : 0.65,
        detuneCents: 5
      })
    }
    // 竖琴流水分解和弦
    const harpOrder = isEnding ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 3, 2, 1]
    harpOrder.forEach((idx, i) => {
      const midi = chord[idx] + (i >= 4 ? 12 : 0)
      notes.push({
        at: barStart + i * (beat * 0.48),
        duration: 1.5 * beat,
        freq: midiToHz(midi),
        wave: 'sine',
        gain: 0.072,
        attack: 0.018,
        release: 0.9
      })
    })
  })

  // 优雅钟琴主旋律（G 大调五声与大七音交织）
  const melody: readonly [number, number, number][] = [
    [1.5, 79, 1.2], [2.75, 78, 0.9], [3.75, 74, 1.4],
    [5.5, 76, 1.2], [6.75, 79, 1.0], [7.75, 81, 1.5],
    [9.5, 83, 1.4], [11.0, 81, 0.9], [12.0, 79, 1.6],
    [13.75, 78, 1.1], [15.0, 81, 1.2],
    [16.25, 83, 1.8], [18.0, 79, 2.0]
  ]
  for (const [beatPos, midi, durBeats] of melody) {
    notes.push({
      at: beatPos * beat,
      duration: durBeats * beat,
      freq: midiToHz(midi),
      wave: 'sine',
      gain: 0.105,
      attack: 0.025,
      release: 0.85
    })
  }

  return {
    id: 'elegant',
    durationSec: 15.5,
    bpm,
    masterGain: 0.34,
    busLowpassHz: 3200,
    notes
  }
}

function buildPlayfulScore(): StyleScoreSpec {
  const bpm = 132
  const beat = 60 / bpm
  const eighth = beat / 2
  const notes: SynthNote[] = []

  // C 大调轻快跳跃进行（每小节 4 拍，共 8 小节 ≈ 14.5s）
  const chords: readonly (readonly number[])[] = [
    [60, 64, 67, 71], // Cmaj7
    [57, 60, 64, 67], // Am7
    [53, 57, 60, 64], // Fmaj7
    [55, 59, 62, 67], // G7
    [60, 64, 67, 72], // C
    [57, 60, 64, 69], // Am
    [53, 57, 60, 65], // F
    [60, 64, 67, 72]  // C 收束
  ]
  const bassRoots = [48, 45, 41, 43, 48, 45, 41, 48]

  chords.forEach((chord, bar) => {
    const barStart = bar * 4 * beat
    const isEnding = bar === chords.length - 1
    const rootHz = midiToHz(bassRoots[bar])
    const fifthHz = midiToHz(bassRoots[bar] + 7)

    // 弹性蹦跳低音（根音-五音交替）
    if (!isEnding) {
      for (let b = 0; b < 4; b += 1) {
        notes.push({
          at: barStart + b * beat,
          duration: beat * 0.42,
          freq: b % 2 === 0 ? rootHz : fifthHz,
          wave: 'triangle',
          gain: 0.13,
          attack: 0.01,
          release: 0.14,
          filterHz: 900
        })
      }
      // 轻快切分泡泡和弦
      for (const offset of [0.5, 2.0, 3.0]) {
        for (const midi of chord.slice(0, 3)) {
          notes.push({
            at: barStart + offset * beat,
            duration: eighth * 0.85,
            freq: midiToHz(midi),
            wave: 'sine',
            gain: 0.052,
            attack: 0.01,
            release: 0.16
          })
        }
      }
    } else {
      for (const midi of chord) {
        notes.push({
          at: barStart,
          duration: 2.6 * beat,
          freq: midiToHz(midi),
          wave: 'sine',
          gain: 0.068,
          attack: 0.02,
          release: 0.75
        })
      }
    }
  })

  // 调皮马林巴主旋律（带休止与俏皮上滑音）
  const melody: readonly [number, number, number, number?][] = [
    [0.0, 72, 0.5], [0.5, 76, 0.5], [1.0, 79, 0.6], [2.0, 84, 0.7], [3.0, 79, 0.5],
    [4.0, 81, 0.6], [5.0, 79, 0.5], [5.5, 76, 0.5], [6.0, 72, 1.0],
    [8.0, 77, 0.5], [8.5, 81, 0.5], [9.0, 84, 0.7], [10.5, 81, 0.5], [11.0, 79, 0.6],
    [12.0, 79, 0.5, 83], [13.0, 83, 0.6], [14.0, 79, 1.0],
    [16.0, 76, 0.5], [16.5, 79, 0.5], [17.0, 84, 0.6], [18.0, 88, 0.7], [19.0, 84, 0.6],
    [20.0, 81, 0.5], [20.5, 84, 0.5], [21.0, 81, 0.6], [22.0, 76, 1.0],
    [24.0, 77, 0.5], [24.5, 79, 0.5], [25.0, 81, 0.5], [25.5, 83, 0.5], [26.0, 84, 1.2],
    [28.0, 84, 0.4, 88], [28.5, 84, 2.0]
  ]
  for (const [beatPos, midi, durBeats, slideToMidi] of melody) {
    notes.push({
      at: beatPos * beat,
      duration: durBeats * beat,
      freq: midiToHz(midi),
      slideToFreq: slideToMidi ? midiToHz(slideToMidi) : undefined,
      slideSec: slideToMidi ? 0.08 : undefined,
      wave: 'triangle',
      gain: 0.115,
      attack: 0.008,
      release: 0.22,
      filterHz: 3000
    })
  }

  return {
    id: 'playful',
    durationSec: 14.5,
    bpm,
    masterGain: 0.34,
    busLowpassHz: 4200,
    notes
  }
}

export const STARTUP_BGM_SCORES: Record<StartupAnimationStyle, StyleScoreSpec> = {
  modern: buildModernScore(),
  elegant: buildElegantScore(),
  playful: buildPlayfulScore()
}
