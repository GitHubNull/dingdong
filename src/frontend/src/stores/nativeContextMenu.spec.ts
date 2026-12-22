// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import {
  applyNativeContextMenu,
  installNativeContextMenuGuard,
  nativeContextMenuEnabled
} from './nativeContextMenu'

function dispatchContextMenu(target: EventTarget = document.body): MouseEvent {
  const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
  target.dispatchEvent(event)
  return event
}

describe('stores/nativeContextMenu', () => {
  beforeEach(() => {
    applyNativeContextMenu(false)
  })

  it('blocks native context menu by default and allows it only when enabled', () => {
    installNativeContextMenuGuard()
    expect(nativeContextMenuEnabled.value).toBe(false)
    expect(dispatchContextMenu().defaultPrevented).toBe(true)

    applyNativeContextMenu(true)
    expect(dispatchContextMenu().defaultPrevented).toBe(false)

    applyNativeContextMenu(undefined)
    expect(dispatchContextMenu().defaultPrevented).toBe(true)
  })

  it('does not stop propagation so custom menus still receive the event', () => {
    installNativeContextMenuGuard()
    applyNativeContextMenu(false)
    const listener = vi.fn()
    document.body.addEventListener('contextmenu', listener)
    const event = dispatchContextMenu()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
    document.body.removeEventListener('contextmenu', listener)
  })
})
