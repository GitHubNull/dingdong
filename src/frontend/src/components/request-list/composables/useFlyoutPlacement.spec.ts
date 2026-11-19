import { describe, expect, it } from 'vitest'
import { computeFlyoutPlacement } from './useFlyoutPlacement'
import { clampMenuPosition } from '../utils/contextMenuPosition'

describe('computeFlyoutPlacement', () => {
  const viewport = { viewportWidth: 1280, viewportHeight: 800 }

  it('opens to the right when there is room', () => {
    const placement = computeFlyoutPlacement(
      { left: 100, right: 300, top: 120 },
      { ...viewport, panelWidth: 300 }
    )
    expect(placement.side).toBe('right')
    expect(placement.style).toMatchObject({ left: '302px', top: '120px', width: '300px' })
  })

  it('flips to the left near the right edge', () => {
    const placement = computeFlyoutPlacement(
      { left: 1000, right: 1200, top: 120 },
      { ...viewport, panelWidth: 300 }
    )
    expect(placement.side).toBe('left')
    expect(placement.style).toMatchObject({ left: '698px' })
  })

  it('clamps the top and reduces height near the bottom edge', () => {
    const placement = computeFlyoutPlacement(
      { left: 100, right: 300, top: 700 },
      { ...viewport, panelWidth: 300 }
    )
    expect(placement.style.maxHeight).toBe('360px')
    expect(placement.style.top).toBe('432px')
  })

  it('shrinks the panel width in a narrow viewport', () => {
    const placement = computeFlyoutPlacement(
      { left: 10, right: 40, top: 40 },
      { viewportWidth: 260, viewportHeight: 500, panelWidth: 300 }
    )
    expect(placement.style.width).toBe('244px')
    expect(placement.style.left).toBe('8px')
  })
})

describe('clampMenuPosition', () => {
  const viewport = { width: 1280, height: 800 }

  it('keeps a menu that fits unchanged', () => {
    expect(
      clampMenuPosition(400, 300, { width: 220, height: 300 }, viewport)
    ).toEqual({ left: 400, top: 300 })
  })

  it('flips left and up at the far edges', () => {
    expect(
      clampMenuPosition(1200, 700, { width: 220, height: 300 }, viewport)
    ).toEqual({ left: 1052, top: 492 })
  })

  it('settles oversized menus at the margin', () => {
    expect(
      clampMenuPosition(100, 100, { width: 1400, height: 900 }, viewport)
    ).toEqual({ left: 8, top: 8 })
  })
})
