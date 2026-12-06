import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { moduleFlash } from '@/stores/moduleFlash'
import { navigationStore } from '@/stores/navigation'
import { authzStore } from '@/stores/authz'

/**
 * 「发送到权限测试」：补全详情 → 把请求保存为目标，当前捕获响应作为基线。
 */
export async function sendRequestToAuthz(request: RequestItem): Promise<number> {
  let full = request
  if (!full.requestBodyBase64 && full.requestBody === undefined) {
    try {
      const detail = await apiService.getRequestDetail(request.id)
      if (detail) full = { ...request, ...detail }
    } catch {
      // 详情拉取失败时退化为列表行已有的元数据（无正文）。
    }
  }

  const headers = (full.headers ?? {}) as Record<string, string>
  const responseHeaders = (full.responseHeaders ?? {}) as Record<string, string>
  const hasBaseline = typeof full.statusCode === 'number' && full.statusCode > 0

  return authzStore.saveTarget({
    method: full.method || 'GET',
    url: full.url,
    headers: JSON.stringify(headers),
    bodyBase64: bodyBase64Of(full.requestBodyBase64, full.requestBody),
    contentType: headerValue(headers, 'content-type') || null,
    baselineStatus: hasBaseline ? full.statusCode : null,
    baselineHeaders: hasBaseline ? headersLines(responseHeaders) : null,
    baselineBodyBase64: hasBaseline
      ? bodyBase64Of(full.responseBodyBase64, full.responseBody)
      : null
  })
}

/** 批量入口：后端去重（批量内保留策略 + 运行时集合）后建目标，返回成功条数。 */
export async function sendRequestsToAuthz(requests: RequestItem[]): Promise<number> {
  if (requests.length === 0) return 0
  // 单条不去重（对标参考：批量路径才走 API 去重）
  if (requests.length === 1) {
    try {
      await sendRequestToAuthz(requests[0])
    } catch {
      return 0
    }
    moduleFlash.notifyModuleSent('authz')
    navigationStore.openModule('authz')
    return 1
  }
  const ids = requests
    .slice(0, 200)
    .map((request) => Number(request.id))
    .filter((id) => Number.isFinite(id))
  if (ids.length === 0) return 0
  try {
    const result = await apiService.authzCreateTargets(ids)
    if (result.created > 0) {
      moduleFlash.notifyModuleSent('authz')
      navigationStore.openModule('authz')
    }
    return result.created
  } catch {
    return 0
  }
}

function headerValue(headers: Record<string, string>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry ? String(entry[1]) : ''
}

function headersLines(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([name, value]) => `${name}: ${String(value)}`)
    .join('\n')
}

function bodyBase64Of(base64: string | undefined, text: string | undefined): string {
  if (base64) return base64
  if (!text) return ''
  let binary = ''
  const bytes = new TextEncoder().encode(text)
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}
