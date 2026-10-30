import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLongPress } from './useLongPress'

function pointerEvent(overrides: Partial<PointerEvent> = {}): PointerEvent {
  return {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX: 0,
    clientY: 0,
    ...overrides
  } as PointerEvent
}

describe('useLongPress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('fires after the hold duration and consumes the following click', () => {
    const onLongPress = vi.fn()
    const longPress = useLongPress(onLongPress)

    longPress.onPointerDown(pointerEvent())
    vi.advanceTimersByTime(499)
    expect(onLongPress).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)

    longPress.onPointerUp()
    expect(longPress.consumeClick()).toBe(true)
    expect(longPress.consumeClick()).toBe(false)
  })

  it('cancels when the pointer moves beyond the tolerance', () => {
    const onLongPress = vi.fn()
    const longPress = useLongPress(onLongPress)

    longPress.onPointerDown(pointerEvent())
    longPress.onPointerMove(pointerEvent({ clientX: 20, clientY: 0 }))
    vi.advanceTimersByTime(600)
    expect(onLongPress).not.toHaveBeenCalled()
    expect(longPress.consumeClick()).toBe(false)
  })

  it('ignores non-primary mouse buttons and cancels on leave', () => {
    const onLongPress = vi.fn()
    const longPress = useLongPress(onLongPress)

    longPress.onPointerDown(pointerEvent({ button: 2 }))
    vi.advanceTimersByTime(600)
    expect(onLongPress).not.toHaveBeenCalled()

    longPress.onPointerDown(pointerEvent())
    longPress.onPointerLeave()
    vi.advanceTimersByTime(600)
    expect(onLongPress).not.toHaveBeenCalled()
  })
})
