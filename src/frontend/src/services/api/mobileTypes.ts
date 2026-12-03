export type NicknameStyle = 'elegant' | 'playful' | 'geek' | 'minimal'

export const NICKNAME_STYLES: NicknameStyle[] = ['elegant', 'playful', 'geek', 'minimal']

export interface QrLink {
  ip: string
  url: string
}

export interface ProxyQrPayload {
  url: string | null
  ips: string[]
  port: number
  running: boolean
  caUrl: string | null
  caPort: number | null
  fp: string
  nickname: string
  hostname: string
  style: string
  links: QrLink[]
}

function normalizeLink(raw: unknown): QrLink | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (typeof value.ip !== 'string' || typeof value.url !== 'string') return null
  if (value.ip === '' || value.url === '') return null
  return { ip: value.ip, url: value.url }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeProxyQrPayload(raw: any): ProxyQrPayload {
  const value = raw ?? {}
  const ips = Array.isArray(value.ips) ? value.ips.filter((ip: unknown) => typeof ip === 'string') : []
  const links = Array.isArray(value.links)
    ? value.links.map(normalizeLink).filter((link: QrLink | null): link is QrLink => link !== null)
    : []
  return {
    url: typeof value.url === 'string' ? value.url : null,
    ips,
    port: typeof value.port === 'number' ? value.port : 0,
    running: Boolean(value.running),
    caUrl: typeof value.caUrl === 'string' ? value.caUrl : null,
    caPort: typeof value.caPort === 'number' ? value.caPort : null,
    fp: typeof value.fp === 'string' ? value.fp : '',
    nickname: typeof value.nickname === 'string' ? value.nickname : '',
    hostname: typeof value.hostname === 'string' ? value.hostname : '',
    style: typeof value.style === 'string' && value.style ? value.style : 'elegant',
    links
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
