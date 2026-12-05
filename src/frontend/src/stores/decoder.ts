/**
 * 编解码器 store：输入、转换链、历史记录
 * 计算经防抖后的 computed 链完成，错误按步捕获
 */

import { i18n } from '@/i18n'
import { computed, ref, watch } from 'vue'
import {
  textData, bytesData, dataByteLength, hexDecodeToBytes,
  getStep, smartDetectSteps,
  type CodecData
} from '@/utils/codec'
import { moduleFlash } from './moduleFlash'
import { navigationStore } from './navigation'

export type DecoderInputMode = 'text' | 'hex'

export interface DecoderHistoryItem {
  input: string
  inputMode: DecoderInputMode
  steps: string[]
  ts: number
}

export type StepResult =
  | { ok: true; data: CodecData }
  | { ok: false; error: string }

export type InputParseResult =
  | { ok: true; data: CodecData }
  | { ok: false; error: string }

const HISTORY_LIMIT = 50
const DEBOUNCE_MS = 300

const input = ref('')
const inputMode = ref<DecoderInputMode>('text')
const steps = ref<string[]>([])
const history = ref<DecoderHistoryItem[]>([])

// 防抖后的输入，驱动计算链（避免哈希/解压随击键重算）
const debouncedInput = ref('')
const debouncedInputMode = ref<DecoderInputMode>('text')
let debounceTimer: ReturnType<typeof setTimeout> | undefined

watch([input, inputMode], () => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debouncedInput.value = input.value
    debouncedInputMode.value = inputMode.value
  }, DEBOUNCE_MS)
}, { immediate: true })

/** 输入解析（hex 模式可能失败） */
const parsedInput = computed<InputParseResult>(() => {
  if (debouncedInputMode.value === 'hex') {
    try {
      return { ok: true, data: bytesData(hexDecodeToBytes(debouncedInput.value)) }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }
  return { ok: true, data: textData(debouncedInput.value) }
})

/** 每步输出；输入解析失败或前置步骤失败时为 null（阻断后续） */
const stepResults = computed<Array<StepResult | null>>(() => {
  const results: Array<StepResult | null> = []
  if (!parsedInput.value.ok) return steps.value.map(() => null)
  let current: CodecData | null = parsedInput.value.data
  for (const id of steps.value) {
    if (current === null) {
      results.push(null)
      continue
    }
    const def = getStep(id)
    if (!def) {
      results.push({ ok: false, error: i18n.global.t('decoder.errors.unknownStep', { id }) })
      current = null
      continue
    }
    try {
      const data = def.run(current)
      results.push({ ok: true, data })
      current = data
    } catch (error) {
      results.push({ ok: false, error: error instanceof Error ? error.message : String(error) })
      current = null
    }
  }
  return results
})

/** 最终输出（未添加步骤时即输入本身） */
const finalResult = computed<StepResult | null>(() => {
  if (!parsedInput.value.ok) return null
  if (steps.value.length === 0) return { ok: true, data: parsedInput.value.data }
  return stepResults.value[stepResults.value.length - 1] ?? null
})

/** 链尾为 JWT 解析时，取该步输入作为 token 供 JwtView 展示 */
const jwtToken = computed<string | null>(() => {
  if (steps.value[steps.value.length - 1] !== 'parse-jwt') return null
  if (steps.value.length === 1) {
    return parsedInput.value.ok ? textOf(parsedInput.value.data).trim() : null
  }
  const prev = stepResults.value[steps.value.length - 2]
  if (!prev || !prev.ok) return null
  return textOf(prev.data).trim()
})

const inputStats = computed(() => {
  if (!parsedInput.value.ok) return { chars: input.value.length, bytes: 0 }
  const data = parsedInput.value.data
  return { chars: input.value.length, bytes: dataByteLength(data) }
})

function textOf(data: CodecData): string {
  if (data.kind === 'text') return data.text
  let out = ''
  for (let i = 0; i < data.bytes.length; i++) out += String.fromCharCode(data.bytes[i])
  return out
}

function snapshot(): DecoderHistoryItem {
  return {
    input: input.value,
    inputMode: inputMode.value,
    steps: [...steps.value],
    ts: Date.now()
  }
}

function pushHistory(): void {
  const item = snapshot()
  const last = history.value[0]
  if (last && last.input === item.input && last.inputMode === item.inputMode &&
      last.steps.join(',') === item.steps.join(',')) {
    return
  }
  history.value = [item, ...history.value].slice(0, HISTORY_LIMIT)
}

function addStep(id: string): void {
  if (!getStep(id)) return
  steps.value = [...steps.value, id]
  pushHistory()
}

function removeStep(index: number): void {
  steps.value = steps.value.filter((_, i) => i !== index)
  pushHistory()
}

function moveStep(index: number, delta: number): void {
  const target = index + delta
  if (target < 0 || target >= steps.value.length) return
  const next = [...steps.value]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  steps.value = next
  pushHistory()
}

function clearSteps(): void {
  if (steps.value.length === 0) return
  steps.value = []
  pushHistory()
}

/** 智能识别：把识别结果实例化为转换链 */
function applySmart(): string[] {
  if (!parsedInput.value.ok) return []
  const detected = smartDetectSteps(parsedInput.value.data)
  if (detected.length > 0) {
    steps.value = detected
    pushHistory()
  }
  return detected
}

function clearInput(): void {
  input.value = ''
  steps.value = []
}

function loadHistory(item: DecoderHistoryItem): void {
  input.value = item.input
  inputMode.value = item.inputMode
  steps.value = [...item.steps]
}

/** 联动入口：把内容送进编解码器并切到该模块 */
function sendToDecoder(text: string): void {
  input.value = text
  inputMode.value = 'text'
  steps.value = []
  pushHistory()
  moduleFlash.notifyModuleSent('decoder')
  navigationStore.openModule('decoder')
}

export const decoderStore = {
  input,
  inputMode,
  steps,
  history,
  parsedInput,
  stepResults,
  finalResult,
  jwtToken,
  inputStats,
  addStep,
  removeStep,
  moveStep,
  clearSteps,
  applySmart,
  clearInput,
  loadHistory,
  sendToDecoder
}
