import { isBinaryContentType } from '../../utils/encoding'

function headerValue(headers: Record<string, unknown>, name: string): string {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  const value = entry?.[1]
  return Array.isArray(value) ? value.join(', ') : String(value ?? '')
}

export function createReplayRequestData(request: any, config: any): Record<string, any> {
  const headers = request.headers || {}
  const body = request.requestBody || ''
  const contentType = headerValue(headers, 'content-type')
  const binaryBody = request.requestBodyBase64
    || ((isBinaryContentType(contentType)
      && /^[A-Za-z0-9+/]*={0,2}$/.test(String(body).trim()))
      ? body
      : '')
  return {
    method: request.method,
    url: request.url,
    headers,
    body: binaryBody ? '' : body,
    ...(binaryBody ? { body_base64: binaryBody } : {}),
    ...(request.bodyDecoded ? { bodyDecoded: true } : {}),
    original_request_id: Number(request.sourceRequestId ?? request.id) || 1,
    ...config
  }
}

export function mapReplayHistory(history: any[]): any[] {
  if (!Array.isArray(history)) return []
  return history.map((row: any) => ({
    ...row,
    statusCode: row.status_code,
    status: row.status_code,
    originalRequestId: String(row.original_request_id ?? ''),
    duration: row.duration ?? 0,
    responseTime: row.duration ?? 0,
    replayTime: row.executed_at,
    request: {
      id: String(row.original_request_id ?? ''),
      method: row.method,
      url: row.url,
      headers: row.headers || {},
      body: row.body || ''
    },
    response: {
      statusCode: row.status_code,
      status: String(row.status_code ?? ''),
      headers: {},
      body: row.response_body || ''
    }
  }))
}
