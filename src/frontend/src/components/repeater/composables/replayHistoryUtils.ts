export function getReplayOriginalRequestId(record: any): string | null {
  const value = record?.original_request_id
    ?? record?.originalRequestId
    ?? record?.originalId
    ?? record?.request?.id
    ?? record?.originalRequest?.id

  if (value === undefined || value === null || value === '') return null
  return String(value)
}

export function scopeReplayHistory(
  history: any[],
  selectedIds: Iterable<string>
): any[] {
  const ids = new Set([...selectedIds].map(String))
  if (ids.size === 0) return []

  return history.filter(record => {
    const originalId = getReplayOriginalRequestId(record)
    return originalId !== null && ids.has(originalId)
  })
}

const URL_PARTS_CACHE_LIMIT = 256
const urlPartsCache = new Map<string, { host: string; path: string }>()

function getUrlParts(url: string) {
  const cached = urlPartsCache.get(url)
  if (cached) return cached
  let parts: { host: string; path: string }
  try {
    const parsed = new URL(url)
    parts = { host: parsed.host, path: `${parsed.pathname}${parsed.search}` }
  } catch {
    parts = { host: '', path: url }
  }
  if (urlPartsCache.size >= URL_PARTS_CACHE_LIMIT) urlPartsCache.clear()
  urlPartsCache.set(url, parts)
  return parts
}

export function normalizeReplayHistoryItem(item: any, index = 0) {
  const request = item.request || item.originalRequest || {}
  const url = item.url || request.url || ''
  const parts = getUrlParts(url)
  const rawStatus = item.statusCode ?? item.status_code
    ?? item.response?.statusCode ?? item.response?.status_code
  const parsedStatus = Number(rawStatus)
  const hasStatus = Number.isFinite(parsedStatus) && parsedStatus > 0
  const rawSuccess = item.success
  const success = typeof rawSuccess === 'boolean'
    ? rawSuccess
    : hasStatus && parsedStatus >= 200 && parsedStatus < 400
  const rawError = item.errorMessage ?? item.error_message ?? item.error
  const errorMessage = typeof rawError === 'string'
    ? rawError
    : rawError ? JSON.stringify(rawError) : ''
  // 序号取持久化的发送序号（删除留空缺）；旧记录缺失时退回展示位置
  const seq = Number(item.seq)

  return {
    ...item,
    index: Number.isFinite(seq) && seq > 0 ? seq : index + 1,
    method: item.method || request.method || '-',
    url,
    host: item.host || request.host || parts.host,
    path: item.path || request.path || parts.path,
    statusCode: hasStatus ? parsedStatus : 0,
    status: hasStatus ? parsedStatus : '-',
    duration: item.duration ?? item.responseTime ?? 0,
    replayTime: item.replayTime || item.timestamp || item.executed_at,
    timestamp: item.timestamp || item.replayTime || item.executed_at,
    success,
    responseSize: Number(item.responseSize ?? item.response_size ?? item.response?.size ?? 0) || 0,
    errorMessage
  }
}
