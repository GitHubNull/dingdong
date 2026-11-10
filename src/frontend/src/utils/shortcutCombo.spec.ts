import { describe, expect, it } from 'vitest'

import {
  comboHasStrongModifier,
  displayCombo,
  eventToCombo,
  splitCombo,
  toPluginShortcut,
  validateCombo,
} from './shortcutCombo'

interface FakeEventInit {
  code: string
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  metaKey?: boolean
}

function fakeEvent(init: FakeEventInit) {
  return init as unknown as KeyboardEvent
}

describe('eventToCombo', () => {
  it('converts letter and digit codes with canonical modifier order', () => {
    expect(
      eventToCombo(fakeEvent({ code: 'KeyI', ctrlKey: true, shiftKey: true }), false),
    ).toBe('Ctrl+Shift+I')
    expect(eventToCombo(fakeEvent({ code: 'Digit1', ctrlKey: true }), false)).toBe('Ctrl+1')
    expect(
      eventToCombo(fakeEvent({ code: 'Digit3', shiftKey: true, altKey: true }), false),
    ).toBe('Alt+Shift+3')
  })

  it('converts function, numpad and mapped keys', () => {
    expect(eventToCombo(fakeEvent({ code: 'F9' }), false)).toBe('F9')
    expect(eventToCombo(fakeEvent({ code: 'Numpad1', ctrlKey: true }), false)).toBe('Ctrl+Num1')
    expect(eventToCombo(fakeEvent({ code: 'ArrowUp', ctrlKey: true }), false)).toBe('Ctrl+Up')
    expect(eventToCombo(fakeEvent({ code: 'Minus', ctrlKey: true }), false)).toBe('Ctrl+-')
  })

  it('returns null for modifier-only, reserved and unknown codes', () => {
    expect(eventToCombo(fakeEvent({ code: 'ControlLeft' }), false)).toBeNull()
    expect(eventToCombo(fakeEvent({ code: 'MetaRight' }), false)).toBeNull()
    expect(eventToCombo(fakeEvent({ code: 'Escape' }), false)).toBeNull()
    expect(eventToCombo(fakeEvent({ code: 'Tab' }), false)).toBeNull()
    expect(eventToCombo(fakeEvent({ code: 'Unidentified' }), false)).toBeNull()
    expect(eventToCombo(fakeEvent({ code: 'F25' }), false)).toBeNull()
  })

  it('normalizes mac Cmd to logical Ctrl', () => {
    expect(eventToCombo(fakeEvent({ code: 'KeyP', metaKey: true }), true)).toBe('Ctrl+P')
    expect(
      eventToCombo(fakeEvent({ code: 'KeyI', metaKey: true, shiftKey: true }), true),
    ).toBe('Ctrl+Shift+I')
    expect(eventToCombo(fakeEvent({ code: 'KeyC', ctrlKey: true }), true)).toBe('Ctrl+C')
    expect(eventToCombo(fakeEvent({ code: 'KeyP', metaKey: true }), false)).toBe('Meta+P')
  })
})

describe('validateCombo', () => {
  it('normalizes case, aliases and modifier order', () => {
    expect(validateCombo('shift+ctrl+i')).toBe('Ctrl+Shift+I')
    expect(validateCombo('Control + alt + DELete')).toBe('Ctrl+Alt+Delete')
    expect(validateCombo('option+a')).toBe('Alt+A')
    expect(validateCombo('cmd+p')).toBe('Meta+P')
  })

  it('rejects reserved keys and unknown keys', () => {
    expect(validateCombo('Escape')).toBeNull()
    expect(validateCombo('Ctrl+Tab')).toBeNull()
    expect(validateCombo('Ctrl+Nonexistent')).toBeNull()
    expect(validateCombo('')).toBeNull()
    expect(validateCombo('Ctrl+Ctrl+1')).toBe('Ctrl+1')
    expect(validateCombo('Ctrl++')).toBeNull()
  })

  it('rejects bare keys outside letters/digits/F-keys', () => {
    expect(validateCombo('Delete')).toBeNull()
    expect(validateCombo('Space')).toBeNull()
    expect(validateCombo('-')).toBeNull()
    expect(validateCombo('Num1')).toBeNull()
    expect(validateCombo('A')).toBe('A')
    expect(validateCombo('9')).toBe('9')
    expect(validateCombo('F5')).toBe('F5')
    expect(validateCombo('Shift+F5')).toBe('Shift+F5')
    expect(validateCombo('Ctrl+Delete')).toBe('Ctrl+Delete')
  })
})

describe('splitCombo / comboHasStrongModifier', () => {
  it('splits canonical combos into parts', () => {
    expect(splitCombo('Ctrl+Shift+I')).toEqual({
      ctrl: true,
      alt: false,
      shift: true,
      meta: false,
      key: 'I',
    })
    expect(splitCombo('bogus+key')).toBeNull()
  })

  it('detects strong modifiers', () => {
    expect(comboHasStrongModifier('Ctrl+1')).toBe(true)
    expect(comboHasStrongModifier('Alt+3')).toBe(true)
    expect(comboHasStrongModifier('Shift+F5')).toBe(false)
    expect(comboHasStrongModifier('F9')).toBe(false)
  })
})

describe('toPluginShortcut', () => {
  it('maps modifiers and codes to plugin format', () => {
    expect(toPluginShortcut('Ctrl+Shift+I')).toBe('CmdOrControl+Shift+KeyI')
    expect(toPluginShortcut('Alt+3')).toBe('Alt+Digit3')
    expect(toPluginShortcut('F9')).toBe('F9')
    expect(toPluginShortcut('Ctrl+-')).toBe('CmdOrControl+Minus')
    expect(toPluginShortcut('Ctrl+Num1')).toBe('CmdOrControl+Numpad1')
    expect(toPluginShortcut('Ctrl+Space')).toBe('CmdOrControl+Space')
    expect(toPluginShortcut('Meta+P')).toBe('Super+KeyP')
    expect(toPluginShortcut('Ctrl+Up')).toBe('CmdOrControl+ArrowUp')
  })

  it('returns null for invalid combos', () => {
    expect(toPluginShortcut('Escape')).toBeNull()
    expect(toPluginShortcut('')).toBeNull()
  })
})

describe('displayCombo', () => {
  it('keeps plain format on non-mac', () => {
    expect(displayCombo('Ctrl+Shift+I', false)).toBe('Ctrl+Shift+I')
  })

  it('shows mac symbols for logical modifiers', () => {
    expect(displayCombo('Ctrl+Shift+I', true)).toBe('⌘⇧I')
    expect(displayCombo('Alt+3', true)).toBe('⌥3')
    expect(displayCombo('F9', true)).toBe('F9')
    expect(displayCombo('Ctrl+Num1', true)).toBe('⌘Num1')
  })
})
