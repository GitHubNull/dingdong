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

export type MobilePairingState = 'idle' | 'advertising' | 'paired' | 'expired' | 'locked'

export interface MobilePairingInfo {
  code: string
  port: number
  expiresAt: number
  ttlSec: number
  hostname: string
  nickname: string
}

export interface MobilePairingStatus {
  state: MobilePairingState
  active: boolean
  code: string
  port: number
  expiresAt: number
  remainingSec: number
  remainingAttempts: number
  failures: number
  pairedDevice: string | null
  pairedAt: number | null
  hostname: string
  nickname: string
  proxyPort: number
}

const PAIRING_STATES: MobilePairingState[] = ['idle', 'advertising', 'paired', 'expired', 'locked']

function normalizePairingState(raw: unknown): MobilePairingState {
  return typeof raw === 'string' && (PAIRING_STATES as string[]).includes(raw)
    ? (raw as MobilePairingState)
    : 'idle'
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeMobilePairingInfo(raw: any): MobilePairingInfo {
  const value = raw ?? {}
  return {
    code: typeof value.code === 'string' ? value.code : '',
    port: typeof value.port === 'number' ? value.port : 0,
    expiresAt: typeof value.expiresAt === 'number' ? value.expiresAt : 0,
    ttlSec: typeof value.ttlSec === 'number' ? value.ttlSec : 0,
    hostname: typeof value.hostname === 'string' ? value.hostname : '',
    nickname: typeof value.nickname === 'string' ? value.nickname : ''
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeMobilePairingStatus(raw: any): MobilePairingStatus {
  const value = raw ?? {}
  const num = (input: unknown): number => (typeof input === 'number' ? input : 0)
  return {
    state: normalizePairingState(value.state),
    active: Boolean(value.active),
    code: typeof value.code === 'string' ? value.code : '',
    port: num(value.port),
    expiresAt: num(value.expiresAt),
    remainingSec: num(value.remainingSec),
    remainingAttempts: num(value.remainingAttempts),
    failures: num(value.failures),
    pairedDevice: typeof value.pairedDevice === 'string' ? value.pairedDevice : null,
    pairedAt: typeof value.pairedAt === 'number' ? value.pairedAt : null,
    hostname: typeof value.hostname === 'string' ? value.hostname : '',
    nickname: typeof value.nickname === 'string' ? value.nickname : '',
    proxyPort: num(value.proxyPort)
  }
}
