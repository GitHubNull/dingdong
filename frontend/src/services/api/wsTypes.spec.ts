import { describe, expect, it } from 'vitest'
import { mapWsFrameFeedPage, mapWsFrame, mapWsFrameDetail, mapWsSession, mapWsStats } from './wsTypes'

describe('wsTypes mappers', () => {
  it('maps session DTO with camelCase fields', () => {
    const session = mapWsSession({
      id: 7,
      requestId: 42,
      url: 'wss://example.com/ws',
      host: 'example.com',
      path: '/ws',
      isTls: true,
      status: 'open',
      frameCountC2s: 3,
      frameCountS2c: 5,
      startedAt: '2026-11-02T08:00:00Z'
    })
    expect(session.id).toBe(7)
    expect(session.requestId).toBe(42)
    expect(session.isTls).toBe(true)
    expect(session.status).toBe('open')
    expect(session.frameCountC2s).toBe(3)
    expect(session.frameCountS2c).toBe(5)
    expect(session.endedAt).toBeUndefined()
  })

  it('normalizes unknown session status to closed', () => {
    expect(mapWsSession({ id: 1, status: 'weird' }).status).toBe('closed')
    expect(mapWsSession({ id: 1 }).status).toBe('closed')
  })

  it('maps c2s direction to outgoing and s2c to incoming', () => {
    const outgoing = mapWsFrame({ id: 1, sessionId: 2, direction: 'c2s', frameType: 'text' })
    const incoming = mapWsFrame({ id: 2, sessionId: 2, direction: 's2c', frameType: 'binary' })
    expect(outgoing.direction).toBe('outgoing')
    expect(incoming.direction).toBe('incoming')
  })

  it('falls back to binary for unknown frame types', () => {
    expect(mapWsFrame({ frameType: 'weird' }).type).toBe('binary')
    expect(mapWsFrame({}).type).toBe('binary')
    expect(mapWsFrame({ frameType: 'ping' }).type).toBe('ping')
  })

  it('carries flags and preview on frames', () => {
    const frame = mapWsFrame({
      id: 9,
      sessionId: 3,
      direction: 'c2s',
      frameType: 'text',
      size: 12,
      isIntercepted: true,
      isModified: false,
      isDropped: false,
      truncated: true,
      preview: '{"hello"'
    })
    expect(frame.isIntercepted).toBe(true)
    expect(frame.truncated).toBe(true)
    expect(frame.preview).toBe('{"hello"')
  })

  it('maps frame detail text and payloadBase64', () => {
    const detail = mapWsFrameDetail({
      id: 4,
      sessionId: 1,
      direction: 's2c',
      frameType: 'text',
      text: 'pong',
      payloadBase64: 'aGVsbG8='
    })
    expect(detail.text).toBe('pong')
    expect(detail.dataBase64).toBe('aGVsbG8=')
  })

  it('maps frame feed page with session metadata', () => {
    const page = mapWsFrameFeedPage({
      total: 2,
      rows: [
        {
          id: 9,
          sessionId: 3,
          direction: 'c2s',
          frameType: 'binary',
          size: 8,
          timestamp: '2026-11-02T08:00:00Z',
          url: 'wss://a.test/ws',
          host: 'a.test',
          isTls: true,
          listenPort: 8888
        }
      ]
    })
    expect(page.total).toBe(2)
    expect(page.rows[0].direction).toBe('outgoing')
    expect(page.rows[0].type).toBe('binary')
    expect(page.rows[0].url).toBe('wss://a.test/ws')
    expect(page.rows[0].listenPort).toBe(8888)
  })

  it('maps stats DTO', () => {
    const stats = mapWsStats({ totalFrames: 10, c2sFrames: 4, s2cFrames: 6, openSessions: 2, totalSessions: 5 })
    expect(stats).toEqual({ totalFrames: 10, c2sFrames: 4, s2cFrames: 6, openSessions: 2, totalSessions: 5 })
  })
})
