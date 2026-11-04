export interface ProxyQrPayload {
  url: string | null
  ips: string[]
  port: number
  running: boolean
  caUrl: string | null
  caPort: number | null
  fp: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeProxyQrPayload(raw: any): ProxyQrPayload {
  const value = raw ?? {}
  return {
    url: typeof value.url === 'string' ? value.url : null,
    ips: Array.isArray(value.ips) ? value.ips.filter((ip: unknown) => typeof ip === 'string') : [],
    port: typeof value.port === 'number' ? value.port : 0,
    running: Boolean(value.running),
    caUrl: typeof value.caUrl === 'string' ? value.caUrl : null,
    caPort: typeof value.caPort === 'number' ? value.caPort : null,
    fp: typeof value.fp === 'string' ? value.fp : ''
  }
}
