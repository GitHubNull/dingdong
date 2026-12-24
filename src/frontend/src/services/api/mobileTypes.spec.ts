import { describe, expect, it } from 'vitest'
import { normalizeMobilePairingInfo, normalizeMobilePairingStatus, normalizeProxyQrPayload } from './mobileTypes'

describe('normalizeProxyQrPayload', () => {
  it('keeps nickname, hostname, style and links', () => {
    const payload = normalizeProxyQrPayload({
      url: 'dingdong-proxy://v1/connect?h=1.2.3.4&p=8888&fp=AA:BB&n=%E6%9C%88%E8%A7%81',
      ips: ['1.2.3.4', '10.0.0.2'],
      port: 8888,
      running: true,
      caUrl: 'http://1.2.3.4:17890/ca.crt',
      caPort: 17890,
      fp: 'AA:BB',
      nickname: '月见',
      hostname: 'dev-box',
      style: 'elegant',
      links: [
        { ip: '1.2.3.4', url: 'dingdong-proxy://v1/connect?h=1.2.3.4&n=%E6%9C%88%E8%A7%81' },
        { ip: '10.0.0.2', url: 'dingdong-proxy://v1/connect?h=10.0.0.2&n=%E6%9C%88%E8%A7%81' }
      ]
    })
    expect(payload.nickname).toBe('月见')
    expect(payload.hostname).toBe('dev-box')
    expect(payload.style).toBe('elegant')
    expect(payload.links).toHaveLength(2)
    expect(payload.links[1]).toEqual({
      ip: '10.0.0.2',
      url: 'dingdong-proxy://v1/connect?h=10.0.0.2&n=%E6%9C%88%E8%A7%81'
    })
  })

  it('fills defaults for a legacy payload without nickname fields', () => {
    const payload = normalizeProxyQrPayload({ url: 'dingdong-proxy://v1/connect?h=1.2.3.4', port: 8888 })
    expect(payload.nickname).toBe('')
    expect(payload.hostname).toBe('')
    expect(payload.style).toBe('elegant')
    expect(payload.links).toEqual([])
  })

  it('drops malformed links and non-string ips', () => {
    const payload = normalizeProxyQrPayload({
      ips: ['1.2.3.4', 42],
      links: [
        { ip: '1.2.3.4', url: 'dingdong-proxy://ok' },
        { ip: '1.2.3.4' },
        { url: 'dingdong-proxy://missing-ip' },
        null,
        'not-an-object'
      ]
    })
    expect(payload.ips).toEqual(['1.2.3.4'])
    expect(payload.links).toEqual([{ ip: '1.2.3.4', url: 'dingdong-proxy://ok' }])
  })

  it('tolerates null input', () => {
    const payload = normalizeProxyQrPayload(null)
    expect(payload.url).toBeNull()
    expect(payload.port).toBe(0)
    expect(payload.ips).toEqual([])
  })
})

describe('normalizeMobilePairing', () => {
  it('keeps pairing info fields and fills defaults', () => {
    const info = normalizeMobilePairingInfo({
      code: '012345',
      port: 54321,
      expiresAt: 1790000000000,
      ttlSec: 120,
      hostname: 'dev-box',
      nickname: '月见'
    })
    expect(info.code).toBe('012345')
    expect(info.port).toBe(54321)
    expect(info.ttlSec).toBe(120)
    expect(info.hostname).toBe('dev-box')
    expect(normalizeMobilePairingInfo(null)).toEqual({
      code: '',
      port: 0,
      expiresAt: 0,
      ttlSec: 0,
      hostname: '',
      nickname: ''
    })
  })

  it('normalizes pairing status states and nullable fields', () => {
    const status = normalizeMobilePairingStatus({
      state: 'advertising',
      active: true,
      code: '012345',
      port: 54321,
      remainingSec: 100,
      remainingAttempts: 4,
      failures: 1,
      pairedDevice: null,
      pairedAt: null,
      nickname: '月见',
      hostname: 'dev-box',
      proxyPort: 8888
    })
    expect(status.state).toBe('advertising')
    expect(status.remainingAttempts).toBe(4)
    expect(status.pairedDevice).toBeNull()
    expect(status.pairedAt).toBeNull()
    expect(status.proxyPort).toBe(8888)

    const odd = normalizeMobilePairingStatus({ state: 'unknown', pairedDevice: 5, pairedAt: 'x' })
    expect(odd.state).toBe('idle')
    expect(odd.active).toBe(false)
    expect(odd.pairedDevice).toBeNull()
    expect(odd.pairedAt).toBeNull()
  })
})
