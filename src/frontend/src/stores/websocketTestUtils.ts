export function feedDto(id: number, sessionId = 1, direction: 'c2s' | 's2c' = 'c2s', frameType = 'text') {
  return {
    id,
    sessionId,
    direction,
    frameType,
    size: 4,
    timestamp: '2026-11-02T08:00:00Z',
    isIntercepted: false,
    isModified: false,
    isDropped: false,
    truncated: false,
    url: 'ws://a.test/ws',
    host: 'a.test',
    isTls: false,
    listenPort: 8888
  }
}

export function sessionDto(id = 1, overrides: Record<string, unknown> = {}) {
  return {
    id,
    url: `ws://a.test/ws/${id}`,
    host: 'a.test',
    path: `/ws/${id}`,
    isTls: false,
    listenPort: 8888,
    status: 'open',
    frameCountC2s: 0,
    frameCountS2c: 0,
    startedAt: '2026-11-02T08:00:00Z',
    ...overrides
  }
}

export function emptyStats() {
  return { totalFrames: 0, c2sFrames: 0, s2cFrames: 0, openSessions: 0, totalSessions: 0 }
}

export const flushPromises = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve()
}
