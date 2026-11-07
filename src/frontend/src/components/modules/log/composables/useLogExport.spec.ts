import { describe, expect, it } from 'vitest'
import type { LogEntry } from '@/services/api/logTypes'
import { csvEscape, logsToCsv, logsToText, toLogLine } from './useLogExport'

function entry(patch: Partial<LogEntry>): LogEntry {
  return {
    id: 1,
    tsMs: 1_762_055_400_123,
    time: '2026-11-02 08:30:00.12345',
    level: 'INFO',
    target: 'dingdong_lib::proxy',
    message: 'hello',
    ...patch
  }
}

describe('toLogLine', () => {
  it('formats a full log line with padded level', () => {
    expect(toLogLine(entry({}))).toBe('2026-11-02 08:30:00.12345 INFO  [dingdong_lib::proxy] hello')
    expect(toLogLine(entry({ level: 'ERROR' }))).toBe(
      '2026-11-02 08:30:00.12345 ERROR [dingdong_lib::proxy] hello'
    )
  })
})

describe('logsToText', () => {
  it('joins lines with trailing newline', () => {
    const text = logsToText([entry({ id: 1 }), entry({ id: 2, message: 'world' })])
    expect(text.endsWith('\n')).toBe(true)
    expect(text.split('\n').filter(Boolean)).toHaveLength(2)
  })
})

describe('csvEscape', () => {
  it('escapes commas quotes and newlines', () => {
    expect(csvEscape('plain')).toBe('plain')
    expect(csvEscape('a,b')).toBe('"a,b"')
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""')
    expect(csvEscape('line1\nline2')).toBe('"line1\nline2"')
  })
})

describe('logsToCsv', () => {
  it('emits header and escaped rows with CRLF endings', () => {
    const csv = logsToCsv([entry({ message: 'a,b' }), entry({ id: 2, target: 'x' })])
    const lines = csv.split('\r\n').filter((line) => line.length > 0)
    expect(lines[0]).toBe('id,ts_ms,time,level,target,message')
    expect(lines[1]).toContain('"a,b"')
    expect(lines).toHaveLength(3)
    expect(csv.endsWith('\r\n')).toBe(true)
  })
})
