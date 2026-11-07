import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCommunicationAdapter } from './adapterFactory'
import { TauriAdapter } from './tauriAdapter'
import { WebDebugAdapter } from './webDebugAdapter'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('createCommunicationAdapter', () => {
  it('always prefers Tauri IPC when injected', () => {
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} })
    expect(createCommunicationAdapter(true)).toBeInstanceOf(TauriAdapter)
    expect(createCommunicationAdapter(false)).toBeInstanceOf(TauriAdapter)
  })

  it('uses WebDebugAdapter only for a development browser', () => {
    vi.stubGlobal('window', {})
    expect(createCommunicationAdapter(true)).toBeInstanceOf(WebDebugAdapter)
  })

  it('does not fall back to Web debugging in production', () => {
    vi.stubGlobal('window', {})
    expect(createCommunicationAdapter(false)).toBeInstanceOf(TauriAdapter)
  })
})
