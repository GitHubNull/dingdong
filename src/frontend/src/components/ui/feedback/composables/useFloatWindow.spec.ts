// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { FLOAT_MARGIN, startFloatDrag, startFloatResize, type FloatGeometry } from './useFloatWindow'

function makeGeo(): FloatGeometry {
  return { x: 100, y: 100, width: 400, height: 200 }
}

function pointer(type: string, x: number, y: number): PointerEvent {
  return new window.PointerEvent(type, { button: 0, clientX: x, clientY: y })
}

function dragStart(x: number, y: number): PointerEvent {
  const event = pointer('pointerdown', x, y)
  Object.defineProperty(event, 'target', { value: document.createElement('div') })
  return event
}

describe('startFloatDrag', () => {
  it('moves the window by pointer delta from the press baseline', () => {
    const geo = makeGeo()
    startFloatDrag(dragStart(150, 150), geo)
    window.dispatchEvent(pointer('pointermove', 200, 180))
    expect(geo.x).toBe(150)
    expect(geo.y).toBe(130)
    window.dispatchEvent(pointer('pointerup', 200, 180))
  })

  it('clamps so a grab margin always stays inside the viewport', () => {
    const geo = makeGeo()
    startFloatDrag(dragStart(150, 150), geo)
    window.dispatchEvent(pointer('pointermove', -5000, -5000))
    expect(geo.x).toBe(-(geo.width - FLOAT_MARGIN))
    expect(geo.y).toBe(0)
    window.dispatchEvent(pointer('pointermove', 9999, 9999))
    expect(geo.x).toBe(window.innerWidth - FLOAT_MARGIN)
    expect(geo.y).toBe(window.innerHeight - FLOAT_MARGIN)
    window.dispatchEvent(pointer('pointerup', 0, 0))
  })

  it('ignores presses starting on interactive children', () => {
    const geo = makeGeo()
    const event = pointer('pointerdown', 150, 150)
    const button = document.createElement('button')
    Object.defineProperty(event, 'target', { value: button })
    startFloatDrag(event, geo)
    window.dispatchEvent(pointer('pointermove', 300, 300))
    expect(geo.x).toBe(100)
    window.dispatchEvent(pointer('pointerup', 300, 300))
  })
})

describe('startFloatResize', () => {
  it('grows and shrinks within limits', () => {
    const geo = makeGeo()
    const limits = { minWidth: 380, minHeight: 160 }
    startFloatResize(pointer('pointerdown', 500, 300), geo, limits)
    window.dispatchEvent(pointer('pointermove', 560, 330))
    expect(geo.width).toBe(460)
    expect(geo.height).toBe(230)
    window.dispatchEvent(pointer('pointermove', -500, -500))
    expect(geo.width).toBe(380)
    expect(geo.height).toBe(160)
    window.dispatchEvent(pointer('pointerup', 0, 0))
  })

  it('reports completion through the done callback', () => {
    const geo = makeGeo()
    let done = false
    startFloatResize(pointer('pointerdown', 500, 300), geo, { minWidth: 100, minHeight: 100 }, () => {
      done = true
    })
    window.dispatchEvent(pointer('pointerup', 500, 300))
    expect(done).toBe(true)
  })
})
