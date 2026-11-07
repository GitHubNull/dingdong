import { markRaw } from 'vue'

import type { AttackType, IntruderBaseRequest } from '@/services/api'

export type IntruderRunStatus = 'running' | 'completed' | 'stopped' | 'error'

/** 一次攻击配置（运行）：模板/类型/载荷摘要快照 + 该次报文统计。仅内存。 */
export interface IntruderRun {
  attackId: string
  runNo: number
  targetId: string
  targetTitle: string
  templateText: string
  attackType: AttackType
  positionCount: number
  payloadSummaries: string[]
  matchNames: string[]
  extractNames: string[]
  showPayloadHits: boolean
  startedAt: number
  finishedAt?: number
  status: IntruderRunStatus
  total: number
  done: number
  errorCount: number
  finishReason: string | null
  startAbs: number
  rowCount: number
  trimmedCount: number
  storeRequests: boolean
  storeResponses: boolean
  baseline: boolean
  baseRequest: IntruderBaseRequest
}

export interface RegisterRunInput {
  attackId: string
  targetId: string
  targetTitle: string
  templateText: string
  attackType: AttackType
  positionCount: number
  payloadSummaries: string[]
  matchNames: string[]
  extractNames: string[]
  showPayloadHits: boolean
  total: number
  storeRequests: boolean
  storeResponses: boolean
  baseline: boolean
  baseRequest: IntruderBaseRequest
}

export function createRun(
  input: RegisterRunInput,
  runNo: number,
  startAbs: number,
  startedAt = Date.now()
): IntruderRun {
  return {
    ...input,
    runNo,
    startedAt,
    status: 'running',
    done: 0,
    errorCount: 0,
    finishReason: null,
    startAbs,
    rowCount: 0,
    trimmedCount: 0,
    baseRequest: markRaw(input.baseRequest)
  }
}
