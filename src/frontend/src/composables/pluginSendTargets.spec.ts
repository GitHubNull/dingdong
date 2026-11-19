import { describe, expect, it } from 'vitest'
import { extractDialogDirective, pluginSendActionOf } from './pluginSendTargets'

describe('extractDialogDirective', () => {
  it('returns directive from data.ddDialog', () => {
    expect(
      extractDialogDirective({ ok: true, data: { ddDialog: { title: '配置扫描', width: 880 } } })
    ).toEqual({ title: '配置扫描', width: 880 })
  })

  it('returns null when ok is false', () => {
    expect(
      extractDialogDirective({ ok: false, data: { ddDialog: { title: 'x' } } })
    ).toBeNull()
  })

  it('returns null when value is not an object', () => {
    expect(extractDialogDirective(null)).toBeNull()
    expect(extractDialogDirective('ddDialog')).toBeNull()
    expect(extractDialogDirective(42)).toBeNull()
  })

  it('returns null when data or ddDialog missing', () => {
    expect(extractDialogDirective({ ok: true })).toBeNull()
    expect(extractDialogDirective({ ok: true, data: {} })).toBeNull()
    expect(extractDialogDirective({ ok: true, data: { ddDialog: null } })).toBeNull()
  })

  it('returns null when ddDialog is not a plain object', () => {
    expect(extractDialogDirective({ ok: true, data: { ddDialog: 'title' } })).toBeNull()
    expect(extractDialogDirective({ ok: true, data: { ddDialog: [1, 2] } })).toBeNull()
  })
})

describe('pluginSendActionOf', () => {
  it('prefers submitTask then falls back to the first action', () => {
    expect(
      pluginSendActionOf({
        actions: [
          { id: 'a', title: 'A' },
          { id: 'submitTask', title: 'S' }
        ]
      })
    ).toBe('submitTask')
    expect(pluginSendActionOf({ actions: [{ id: 'a', title: 'A' }] })).toBe('a')
    expect(pluginSendActionOf({ actions: [] })).toBeNull()
  })
})
