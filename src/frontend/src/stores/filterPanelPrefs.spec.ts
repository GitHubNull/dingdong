// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { filterPanelPref, setFilterPanelState } from './filterPanelPrefs'

describe('filterPanelPrefs', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('defaults to collapsed for both surfaces, independently writable', () => {
    expect(filterPanelPref('httpHistory').state).toBe('collapsed')
    expect(filterPanelPref('traffic').state).toBe('collapsed')
    setFilterPanelState('httpHistory', 'floating')
    expect(filterPanelPref('httpHistory').state).toBe('floating')
    expect(filterPanelPref('traffic').state).toBe('collapsed')
  })

  it('persists state changes to localStorage', async () => {
    setFilterPanelState('traffic', 'inline')
    await new Promise(resolve => setTimeout(resolve, 0))
    const raw = localStorage.getItem('dd-filter-panel-prefs')
    expect(raw).toBeTruthy()
    const parsed = JSON.parse(String(raw)) as Record<string, { state: string }>
    expect(parsed.traffic.state).toBe('inline')
  })

  it('tolerates corrupted stored payloads', async () => {
    localStorage.setItem('dd-filter-panel-prefs', '{not json')
    vi.resetModules()
    const fresh = await import('./filterPanelPrefs')
    expect(fresh.filterPanelPref('httpHistory').state).toBe('collapsed')
    expect(fresh.filterPanelPref('traffic').state).toBe('collapsed')
  })
})
