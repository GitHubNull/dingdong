// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useResizableLayout } from './useResizableLayout'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

function container(width: number, height: number): { v: { clientWidth: number; clientHeight: number } } {
  return { v: { clientWidth: width, clientHeight: height } }
}

beforeEach(() => {
  localStorage.clear()
})

describe('useResizableLayout', () => {
  it('adds the drag delta to the press baseline instead of stacking cumulative deltas', () => {
    const host = container(1000, 500)
    const layout = useResizableLayout(
      ref(host.v as unknown as HTMLElement),
      { defaultLeftWidth: 50, defaultTopHeight: 50, minLeftWidth: 20, maxLeftWidth: 80 }
    )
    layout.horizontalStart()
    layout.horizontalResize(100)
    expect(layout.leftWidth.value).toBe(60)
    layout.horizontalResize(200)
    expect(layout.leftWidth.value).toBe(70)
    layout.horizontalResize(10000)
    expect(layout.leftWidth.value).toBe(80)
    layout.horizontalResize(-10000)
    expect(layout.leftWidth.value).toBe(20)
  })

  it('clamps vertical resizing and ignores zero-sized containers', () => {
    const host = container(0, 0)
    const layout = useResizableLayout(
      ref(host.v as unknown as HTMLElement),
      { defaultTopHeight: 50, minTopHeight: 20, maxTopHeight: 80 }
    )
    layout.verticalStart()
    layout.verticalResize(250)
    expect(layout.topHeight.value).toBe(50)

    host.v.clientHeight = 500
    layout.verticalResize(50)
    expect(layout.topHeight.value).toBe(60)
    layout.verticalResize(5000)
    expect(layout.topHeight.value).toBe(80)
  })

  it('persists on resize end and restores valid values on the next instance', () => {
    const host = container(1000, 1000)
    const options = {
      storageKey: 'test.layout',
      defaultLeftWidth: 50,
      defaultTopHeight: 50,
      minLeftWidth: 20,
      maxLeftWidth: 80,
      minTopHeight: 20,
      maxTopHeight: 80
    }
    const first = useResizableLayout(ref(host.v as unknown as HTMLElement), options)
    first.horizontalStart()
    first.horizontalResize(150)
    first.horizontalEnd()
    first.verticalStart()
    first.verticalResize(-100)
    first.verticalEnd()
    expect(JSON.parse(localStorage.getItem('test.layout') || '{}')).toEqual({
      leftWidth: 65,
      topHeight: 40
    })

    const restored = useResizableLayout(ref(host.v as unknown as HTMLElement), options)
    expect(restored.leftWidth.value).toBe(65)
    expect(restored.topHeight.value).toBe(40)

    localStorage.setItem('test.layout', JSON.stringify({ leftWidth: 99, topHeight: 1 }))
    const invalid = useResizableLayout(ref(host.v as unknown as HTMLElement), options)
    expect(invalid.leftWidth.value).toBe(50)
    expect(invalid.topHeight.value).toBe(50)
  })
})
