export interface SiteMapPath {
  path: string
  requestCount: number
  okCount: number
  errorCount: number
}

export interface SiteMapHost {
  host: string
  isTls: boolean
  port: number
  requestCount: number
  okCount: number
  errorCount: number
  paths: SiteMapPath[]
}

export interface SiteMapRequest {
  id: number
  method: string
  url: string
  path: string
  statusCode: number
  responseLength: number
  contentType: string
  timestamp: string
}

export function mapSiteMapHost(row: any): SiteMapHost {
  return {
    host: row?.host ?? '',
    isTls: Boolean(row?.is_tls),
    port: Number(row?.port ?? 0),
    requestCount: Number(row?.request_count ?? 0),
    okCount: Number(row?.ok_count ?? 0),
    errorCount: Number(row?.error_count ?? 0),
    paths: Array.isArray(row?.paths) ? row.paths.map(mapSiteMapPath) : []
  }
}

export function mapSiteMapPath(row: any): SiteMapPath {
  return {
    path: row?.path ?? '',
    requestCount: Number(row?.request_count ?? 0),
    okCount: Number(row?.ok_count ?? 0),
    errorCount: Number(row?.error_count ?? 0)
  }
}

export function mapSiteMapRequest(row: any): SiteMapRequest {
  return {
    id: Number(row?.id ?? 0),
    method: row?.method ?? '',
    url: row?.url ?? '',
    path: row?.path ?? '',
    statusCode: Number(row?.status_code ?? 0),
    responseLength: Number(row?.response_length ?? 0),
    contentType: row?.content_type ?? '',
    timestamp: row?.timestamp ?? ''
  }
}
