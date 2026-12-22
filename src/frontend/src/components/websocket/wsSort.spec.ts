// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest'
import type { WsSession } from '@/services/api'
import {
  WS_FRAME_SORT_STORAGE_KEY,
  WS_SESSION_SORT_FIELDS,
  WS_SESSION_SORT_STORAGE_KEY,
  nextWsSort,
  readWsSort,
  sortWsSessions,
  writeWsSort,
  type WsSortState
} from './wsSort'

function session(id: number, patch: Partial<WsSession> = {}): WsSession {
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
    startedAt: '2026-12-22T20:00:00+08:00',
    ...patch
  }
}

beforeEach(() => {
  localStorage.clear()
})

describe('wsSort state helpers', () => {
  it('cycles asc → desc → default and starts ascending on a new column', () => {
    let state: WsSortState = { field: '', order: null }
    state = nextWsSort(state, 'url')
    expect(state).toEqual({ field: 'url', order: 'asc' })
    state = nextWsSort(state, 'url')
    expect(state).toEqual({ field: 'url', order: 'desc' })
    state = nextWsSort(state, 'id')
    expect(state).toEqual({ field: 'id', order: 'asc' })
    state = nextWsSort(state, 'id')
    state = nextWsSort(state, 'id')
    expect(state).toEqual({ field: '', order: null })
  })

  it('persists and restores valid sorts, ignoring invalid payloads and fields', () => {
    const key = WS_SESSION_SORT_STORAGE_KEY
    writeWsSort(key, { field: 'frames', order: 'desc' })
    expect(readWsSort(key, WS_SESSION_SORT_FIELDS)).toEqual({ field: 'frames', order: 'desc' })

    writeWsSort(key, { field: '', order: null })
    expect(localStorage.getItem(key)).toBeNull()

    localStorage.setItem(key, JSON.stringify({ field: 'evil', order: 'asc' }))
    expect(readWsSort(key, WS_SESSION_SORT_FIELDS)).toEqual({ field: '', order: null })

    localStorage.setItem(key, JSON.stringify({ field: 'url', order: 'sideways' }))
    expect(readWsSort(key, WS_SESSION_SORT_FIELDS)).toEqual({ field: '', order: null })

    localStorage.setItem(WS_FRAME_SORT_STORAGE_KEY, '{bad')
    expect(readWsSort(WS_FRAME_SORT_STORAGE_KEY, ['id'])).toEqual({ field: '', order: null })
  })
})

describe('sortWsSessions', () => {
  const sessions = [
    session(2, { url: 'ws://beta.test/ws', status: 'error', frameCountC2s: 1, frameCountS2c: 1, startedAt: '2026-12-22T20:03:00+08:00' }),
    session(1, { url: 'ws://alpha.test/ws', status: 'open', frameCountC2s: 4, frameCountS2c: 2, startedAt: '2026-12-22T20:01:00+08:00' }),
    session(3, { url: 'ws://gamma.test/ws', status: 'closed', frameCountC2s: 0, frameCountS2c: 1, startedAt: '2026-12-22T20:02:00+08:00' })
  ]
  const ids = (state: WsSortState) => sortWsSessions(sessions, state).map((item) => item.id)

  it('keeps the original order when no sort is active', () => {
    expect(ids({ field: '', order: null })).toEqual([2, 1, 3])
  })

  it('sorts by id, url and start time', () => {
    expect(ids({ field: 'id', order: 'asc' })).toEqual([1, 2, 3])
    expect(ids({ field: 'id', order: 'desc' })).toEqual([3, 2, 1])
    expect(ids({ field: 'url', order: 'asc' })).toEqual([1, 2, 3])
    expect(ids({ field: 'url', order: 'desc' })).toEqual([3, 2, 1])
    expect(ids({ field: 'startedAt', order: 'asc' })).toEqual([1, 3, 2])
    expect(ids({ field: 'startedAt', order: 'desc' })).toEqual([2, 3, 1])
  })

  it('sorts status by lifecycle rank and frames by sent+received total', () => {
    expect(ids({ field: 'status', order: 'asc' })).toEqual([1, 3, 2])
    expect(ids({ field: 'status', order: 'desc' })).toEqual([2, 3, 1])
    expect(ids({ field: 'frames', order: 'desc' })).toEqual([1, 2, 3])
    expect(ids({ field: 'frames', order: 'asc' })).toEqual([3, 2, 1])
  })
})
