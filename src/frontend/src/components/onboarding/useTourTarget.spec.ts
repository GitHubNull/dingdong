// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useTourTarget } from './useTourTarget'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

function rect(top: number, left: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({})
  } as DOMRect
}

describe('useTourTarget', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    HTMLElement.prototype.scrollIntoView = vi.fn()
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(performance.now())
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('finds the first visible target and measures it', () => {
    const hidden = document.createElement('div')
    hidden.dataset.tour = 'hidden'
    hidden.style.display = 'none'
    const visible = document.createElement('button')
    visible.dataset.tour = 'target'
    vi.spyOn(visible, 'getBoundingClientRect').mockReturnValue(rect(20, 30, 100, 40))
    document.body.append(hidden, visible)

    const target = useTourTarget()
    target.refresh(['hidden', 'target'])

    expect(target.rect.value).toMatchObject({ top: 20, left: 30, width: 100, height: 40 })
    expect(visible.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    target.stop()
  })

  it('updates the measured rect on viewport events', () => {
    const element = document.createElement('div')
    element.dataset.tour = 'target'
    const getRect = vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect(10, 10, 50, 20))
    document.body.appendChild(element)
    const target = useTourTarget()
    target.refresh(['target'])

    getRect.mockReturnValue(rect(30, 40, 60, 25))
    window.dispatchEvent(new Event('resize'))

    expect(target.rect.value).toMatchObject({ top: 30, left: 40, width: 60, height: 25 })
    target.stop()
  })

  it('gives up after bounded retries when no target exists', () => {
    vi.useFakeTimers()
    const target = useTourTarget()
    target.refresh(['missing'])

    vi.advanceTimersByTime(2400)
    expect(target.rect.value).toBeNull()
    target.stop()
  })

  it('stop clears observers and the current rect', () => {
    const element = document.createElement('div')
    element.dataset.tour = 'target'
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect(1, 2, 3, 4))
    document.body.appendChild(element)
    const target = useTourTarget()
    target.refresh(['target'])
    expect(target.rect.value).not.toBeNull()

    target.stop()
    expect(target.rect.value).toBeNull()
  })
})
