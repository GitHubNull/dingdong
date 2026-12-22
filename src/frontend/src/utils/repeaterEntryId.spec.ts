import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  mergeRepeaterTargets,
  newRepeaterEntryId,
  repeaterEntryTimestamp,
  sortRepeaterTargets
} from './repeaterEntryId'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('repeater entry ordering', () => {
  it('generates strictly increasing timestamps even within the same millisecond', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const first = newRepeaterEntryId()
    const second = newRepeaterEntryId()
    const third = newRepeaterEntryId()

    expect(first).toMatch(/^repeater-/)
    expect(first).not.toBe(second)
    expect(repeaterEntryTimestamp(first)).toBe(1_700_000_000_000)
    expect(repeaterEntryTimestamp(second)).toBe(1_700_000_000_001)
    expect(repeaterEntryTimestamp(third)).toBe(1_700_000_000_002)
  })

  it('parses timestamps only from prefixed timestamped ids', () => {
    expect(repeaterEntryTimestamp('repeater-1700000000123-abc123')).toBe(1_700_000_000_123)
    expect(repeaterEntryTimestamp('session-1700000000456-xyz')).toBe(1_700_000_000_456)
    expect(repeaterEntryTimestamp('repeater-bound-1')).toBeNull()
    expect(repeaterEntryTimestamp('42')).toBeNull()
    expect(repeaterEntryTimestamp(null)).toBeNull()
  })

  it('sorts targets by entry creation time while keeping legacy ids in relative order first', () => {
    const items = [
      { id: 'repeater-300-c' },
      { id: 'legacy-b' },
      { id: 'repeater-100-a' },
      { id: 'legacy-a' },
      { id: 'repeater-200-b' }
    ]
    expect(sortRepeaterTargets(items).map((item) => item.id)).toEqual([
      'legacy-b',
      'legacy-a',
      'repeater-100-a',
      'repeater-200-b',
      'repeater-300-c'
    ])
  })

  it('merges targets by id and restores chronological array order', () => {
    const stored = [{ id: 'repeater-300-c' }, { id: 'repeater-100-a' }]
    const incoming = [
      { id: 'repeater-200-b' },
      { id: 'repeater-300-c' },
      { id: 'repeater-400-d' }
    ]
    expect(mergeRepeaterTargets(stored, incoming).map((item) => item.id)).toEqual([
      'repeater-100-a',
      'repeater-200-b',
      'repeater-300-c',
      'repeater-400-d'
    ])
    expect(mergeRepeaterTargets(stored, [])).toBe(stored)
  })
})
