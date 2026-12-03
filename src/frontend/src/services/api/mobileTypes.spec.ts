import { describe, expect, it } from 'vitest'
import { normalizeProxyQrPayload } from './mobileTypes'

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
