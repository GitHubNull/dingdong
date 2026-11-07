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

export interface AdbInstallStep {
  name: string
  command: string
  ok: boolean
  output: string
}

export interface AdbInstallResult {
  success: boolean
  persistent: boolean
  message: string
  steps: AdbInstallStep[]
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeAdbInstallResult(raw: any): AdbInstallResult {
  const value = raw ?? {}
  const steps = Array.isArray(value.steps) ? value.steps : []
  return {
    success: Boolean(value.success),
    persistent: Boolean(value.persistent),
    message: typeof value.message === 'string' ? value.message : '',
    steps: steps.map((step: any) => ({
      name: typeof step?.name === 'string' ? step.name : '',
      command: typeof step?.command === 'string' ? step.command : '',
      ok: Boolean(step?.ok),
      output: typeof step?.output === 'string' ? step.output : ''
    }))
  }
}
