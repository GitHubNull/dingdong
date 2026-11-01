export function createReplayRequestData(request: any, config: any): Record<string, any> {
  return {
    method: request.method,
    url: request.url,
    headers: request.headers || {},
    body: request.requestBody || '',
    original_request_id: Number(request.id) || 1,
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
