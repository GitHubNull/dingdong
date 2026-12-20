/**
 * 手动流水线绑定：错误前缀、白名单清洗与绑定识别 helper。
 * 后端本地阻止错误带 `MANUAL_PIPELINE_BLOCKED:` 前缀；前端据此区分“未发出网络请求”与普通网络失败。
 */

import type { ManualPipelineBinding } from './apiTypes'

export const MANUAL_PIPELINE_BLOCKED_PREFIX = 'MANUAL_PIPELINE_BLOCKED:'

const MAX_GRAPH_ID_LEN = 256

/**
 * 从 catch 到的未知错误中剥离阻止前缀；非阻止错误返回 null。兼容 string 与 Error。
 * ipcApiService 会给错误包裹 `操作 <op> 失败：<原始消息>`，前缀不一定在字符串开头，
 * 因此按 indexOf 定位标记并返回其后原因。
 */
export function parseManualPipelineBlockedError(error: unknown): string | null {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String(error ?? '')
  const text = raw.trim()
  const index = text.indexOf(MANUAL_PIPELINE_BLOCKED_PREFIX)
  if (index < 0) return null
  return text.slice(index + MANUAL_PIPELINE_BLOCKED_PREFIX.length).trim()
}

export function isManualPipelineBlockedError(error: unknown): boolean {
  return parseManualPipelineBlockedError(error) !== null
}

/**
 * 白名单提取手动绑定：
 * - 未携带返回 `{ binding: null, error: null }`；
 * - 携带但结构非法返回 `{ binding: null, error: 原因 }`（前端拒绝发送）；
 * - 只带出已知字段，`encryptGraphId` trim 后必须非空且不过长。
 */
export function sanitizeManualPipelineBinding(raw: unknown): {
  binding: ManualPipelineBinding | null
  error: string | null
} {
  if (raw === undefined || raw === null) return { binding: null, error: null }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { binding: null, error: '绑定数据格式非法' }
  }
  const object = raw as Record<string, unknown>
  const rawId = object.encryptGraphId
  if (typeof rawId !== 'string') {
    return { binding: null, error: '缺少加密图 ID（encryptGraphId）' }
  }
  const encryptGraphId = rawId.trim()
  if (!encryptGraphId) {
    return { binding: null, error: '加密图 ID 不能为空' }
  }
  if (encryptGraphId.length > MAX_GRAPH_ID_LEN) {
    return { binding: null, error: '加密图 ID 过长' }
  }
  const binding: ManualPipelineBinding = { encryptGraphId }
  const name = (key: 'encryptGraphName' | 'decryptGraphName'): void => {
    const value = object[key]
    if (typeof value === 'string' && value.trim()) binding[key] = value.trim()
  }
  if (typeof object.encryptGraphName === 'string' || typeof object.encryptGraphName === 'undefined') {
    name('encryptGraphName')
  }
  if (typeof object.decryptGraphId === 'string' && object.decryptGraphId.trim()) {
    binding.decryptGraphId = object.decryptGraphId.trim()
  }
  if (
    typeof object.decryptGraphName === 'string' ||
    typeof object.decryptGraphName === 'undefined'
  ) {
    name('decryptGraphName')
  }
  const source = object.sourceRequestId
  if (typeof source === 'number' && Number.isFinite(source)) {
    binding.sourceRequestId = source
  } else if (typeof source === 'string' && source.trim()) {
    binding.sourceRequestId = source.trim()
  }
  return { binding, error: null }
}

function bindingPresent(value: unknown): boolean {
  return value !== undefined && value !== null
}

/** 重放条目/历史行是否带手动绑定（检查顶层与本地历史的嵌套 request/originalRequest）。 */
export function hasManualBinding(record: unknown): boolean {
  if (!record || typeof record !== 'object') return false
  const source = record as Record<string, unknown>
  if (bindingPresent(source.manualPipeline) || bindingPresent(source.manual_pipeline)) return true
  for (const key of ['request', 'originalRequest', 'original_request']) {
    const nested = source[key]
    if (!nested || typeof nested !== 'object') continue
    const nestedRecord = nested as Record<string, unknown>
    if (
      bindingPresent(nestedRecord.manualPipeline) ||
      bindingPresent(nestedRecord.manual_pipeline)
    ) {
      return true
    }
  }
  return false
}
