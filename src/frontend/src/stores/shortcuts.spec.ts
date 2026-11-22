// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => {
  const state = {
    globalSupported: true,
    registerCalls: [] as { combo: string }[],
    unregisterCalls: [] as { combo: string }[],
    registerHandlers: new Map<string, () => void>(),
    registerFailures: new Set<string>(),
    unregisterFailures: new Set<string>(),
    pluginActionCalls: [] as { pluginId: string; actionId: string }[],
    pluginActionFailures: new Set<string>(),
    toastErrors: [] as string[],
    pluginList: [] as Array<Record<string, unknown>>,
    reset(): void {
      state.globalSupported = true
      state.registerCalls.length = 0
      state.unregisterCalls.length = 0
      state.registerHandlers.clear()
      state.registerFailures.clear()
      state.unregisterFailures.clear()
      state.pluginActionCalls.length = 0
      state.pluginActionFailures.clear()
      state.toastErrors.length = 0
      state.pluginList = []
    },
  }
  return state
})

vi.mock('@/services/api/shortcutTauriApi', () => ({
  isGlobalShortcutSupported: () => mocks.globalSupported,
  registerGlobalShortcut: vi.fn(async (combo: string, onPressed: () => void) => {
    if (!mocks.globalSupported) return false
    await Promise.resolve()
    if (mocks.registerFailures.has(combo)) throw new Error('taken')
    mocks.registerCalls.push({ combo })
    mocks.registerHandlers.set(combo, onPressed)
    return true
  }),
  unregisterGlobalShortcut: vi.fn(async (combo: string) => {
    if (!mocks.globalSupported) return
    if (mocks.unregisterFailures.has(combo)) throw new Error('not registered')
    mocks.unregisterCalls.push({ combo })
    mocks.registerHandlers.delete(combo)
  }),
  unregisterAllGlobalShortcuts: vi.fn(async () => undefined),
}))

vi.mock('@/services/api', () => ({
  apiService: {
    listPlugins: vi.fn(async () => mocks.pluginList),
  },
}))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    callPluginAction: vi.fn(async (pluginId: string, actionId: string) => {
      if (mocks.pluginActionFailures.has(`${pluginId}::${actionId}`)) throw new Error('plugin not running')
      mocks.pluginActionCalls.push({ pluginId, actionId })
      return {}
    }),
  },
}))

vi.mock('@/composables/useToast', () => ({
  toast: { error: vi.fn((message: string) => { mocks.toastErrors.push(message) }) },
}))

vi.mock('@/i18n', () => ({
  i18n: { global: { t: (key: string) => key } },
}))

import { navigationStore } from './navigation'
import { pluginsStore } from './plugins'
import {
  defaultBuiltinBindings,
  loadPersistedBindings,
  SHORTCUTS_STORAGE_KEY,
} from './shortcutModel'
import { shortcutsStore } from './shortcuts'
import { fakeKeyEvent, flush, keydownHandler } from './shortcuts.spec.helpers'

const LEGACY_MODULE_ORDER = ['proxy', 'traffic', 'target', 'repeater', 'intruder', 'decoder', 'log', 'settings', 'plugins']

beforeEach(() => {
  vi.clearAllMocks()
  mocks.reset()
  localStorage.clear()
  shortcutsStore.resetForTest()
  shortcutsStore.uninstallDispatcher()
})

describe('shortcutsStore init', () => {
  it('loads default builtin bindings on first init', async () => {
    await shortcutsStore.init()
    expect(shortcutsStore.draft.value.builtin['module.proxy']).toEqual({ combo: 'Ctrl+1', global: false })
    expect(shortcutsStore.draft.value.builtin['module.mock']).toEqual({ combo: 'Ctrl+0', global: false })
    // 后加的并发测试/报文比较模块默认不绑定（Ctrl+1..9/0 已占满）。
    expect([shortcutsStore.draft.value.builtin['module.hammer'], shortcutsStore.draft.value.builtin['module.comparer']]).toEqual([{ combo: '', global: false }, { combo: '', global: false }])
    expect(Object.keys(shortcutsStore.draft.value.builtin)).toHaveLength(12)
  })

  it('reloads persisted bindings including plugin section', async () => {
    localStorage.setItem(
      SHORTCUTS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        builtin: { 'module.proxy': { combo: 'Alt+X', global: false } },
        plugin: { 'p1::ping': { combo: 'Alt+P', global: true } },
      }),
    )
    await shortcutsStore.init()
    // 内置绑定与持久化合并：持久化覆盖默认值，其余回默认
    expect(shortcutsStore.bindings.value.builtin['module.proxy']).toEqual({ combo: 'Alt+X', global: false })
    expect(shortcutsStore.bindings.value.builtin['module.traffic']).toEqual({ combo: 'Ctrl+2', global: false })
    expect(shortcutsStore.bindings.value.builtin['module.mock']).toEqual({ combo: 'Ctrl+0', global: false })
    expect(shortcutsStore.bindings.value.plugin['p1::ping']).toEqual({ combo: 'Alt+P', global: true })
  })

  it('drops persisted entries with invalid combos', () => {
    localStorage.setItem(
      SHORTCUTS_STORAGE_KEY,
      JSON.stringify({ version: 1, builtin: { 'module.proxy': { combo: 'Not A Combo', global: false } }, plugin: { 'evil::x': { combo: 'Ctrl+Nonexistent', global: false } } }),
    )
    const loaded = loadPersistedBindings()
    expect(loaded.builtin['module.proxy']).toEqual({ combo: 'Ctrl+1', global: false })
    expect(Object.keys(loaded.plugin)).toHaveLength(0)
  })

  it('migrates untouched legacy default layout to toolbar-aligned defaults', () => {
    const builtin: Record<string, { combo: string; global: boolean }> = {}
    LEGACY_MODULE_ORDER.forEach((module, index) => { builtin[`module.${module}`] = { combo: `Ctrl+${index + 1}`, global: true } })
    builtin['proxy.toggleProxy'] = { combo: 'Ctrl+F1', global: false }
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify({ version: 1, builtin, plugin: {} }))
    const loaded = loadPersistedBindings()
    expect(loaded.builtin['module.repeater']).toEqual({ combo: 'Ctrl+3', global: true })
    expect(loaded.builtin['module.settings']).toEqual({ combo: 'Ctrl+9', global: true })
  })

  it('registers each global combo exactly once despite overlapping syncs', async () => {
    localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify({ version: 1, builtin: Object.fromEntries(['proxy', 'traffic', 'target', 'repeater', 'intruder', 'decoder', 'log', 'settings', 'plugins'].map((module, index) => [`module.${module}`, { combo: `Ctrl+${index + 1}`, global: true }])), plugin: {} }))
    await shortcutsStore.init()
    expect(mocks.registerCalls.map((call) => call.combo)).toEqual(['Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5', 'Ctrl+6', 'Ctrl+7', 'Ctrl+8', 'Ctrl+9'])
  })
})

describe('shortcutsStore draft editing', () => {
  beforeEach(async () => {
    await shortcutsStore.init()
  })

  it('marks conflicts and blocks saving until resolved', async () => {
    shortcutsStore.setDraftBinding('module.proxy', 'Alt+X')
    shortcutsStore.setDraftBinding('module.traffic', 'Alt+X')
    expect(shortcutsStore.draftConflicts.value).toHaveLength(1)
    expect(await shortcutsStore.saveDraft()).toBe(false)

    shortcutsStore.setDraftBinding('module.traffic', 'Alt+Y')
    expect(shortcutsStore.draftConflicts.value).toHaveLength(0)
    expect(await shortcutsStore.saveDraft()).toBe(true)
    expect(shortcutsStore.bindings.value.builtin['module.traffic']).toEqual({
      combo: 'Alt+Y',
      global: false,
    })
    expect(JSON.parse(localStorage.getItem(SHORTCUTS_STORAGE_KEY)!).builtin['module.traffic']).toEqual({
      combo: 'Alt+Y',
      global: false,
    })
  })

  it('tracks dirty state and resets to defaults', async () => {
    expect(shortcutsStore.dirty.value).toBe(false)
    shortcutsStore.setDraftBinding('module.proxy', 'Alt+Z')
    expect(shortcutsStore.dirty.value).toBe(true)
    shortcutsStore.setDraftBinding('module.proxy', 'Ctrl+1')
    shortcutsStore.setDraftGlobal('proxy.toggleProxy', true)
    expect(shortcutsStore.dirty.value).toBe(true)
    shortcutsStore.resetDraftDefaults()
    expect(shortcutsStore.dirty.value).toBe(false)
    expect(shortcutsStore.draft.value.builtin).toEqual(defaultBuiltinBindings())
    expect(Object.keys(shortcutsStore.draft.value.plugin)).toHaveLength(0)
  })

  it('clears bindings and removes orphan plugin keys', async () => {
    mocks.pluginList = [
      { id: 'p1', name: 'demo', actions: [{ id: 'ping', title: 'Ping', description: '' }] },
    ]
    await pluginsStore.load()
    const orphanKey = 'removed::gone'
    shortcutsStore.setDraftBinding(orphanKey, 'Alt+Q')
    expect(shortcutsStore.orphanPluginKeys.value).toContain(orphanKey)
    shortcutsStore.removePluginBindings([orphanKey])
    expect(shortcutsStore.orphanPluginKeys.value).not.toContain(orphanKey)

    shortcutsStore.setDraftBinding('p1::ping', 'Alt+P')
    expect(shortcutsStore.orphanPluginKeys.value).not.toContain('p1::ping')
    shortcutsStore.clearDraftBinding('p1::ping')
    expect(shortcutsStore.draft.value.plugin['p1::ping']?.combo).toBe('')
  })
})

describe('shortcutsStore global sync', () => {
  beforeEach(async () => {
    await shortcutsStore.init()
  })

  it('registers and unregisters global combos on save', async () => {
    shortcutsStore.setDraftGlobal('module.proxy', true)
    await shortcutsStore.saveDraft()
    await flush()
    expect(mocks.registerCalls).toEqual([{ combo: 'Ctrl+1' }])

    shortcutsStore.setDraftGlobal('module.proxy', false)
    await shortcutsStore.saveDraft()
    await flush()
    expect(mocks.unregisterCalls).toEqual([{ combo: 'Ctrl+1' }])
  })

  it('re-registers when a global combo is rebound to another action', async () => {
    shortcutsStore.setDraftGlobal('module.proxy', true)
    await shortcutsStore.saveDraft()
    await flush()
    // 同组合换绑另一动作：先解除 proxy 占用（否则构成冲突，保存被阻止）
    shortcutsStore.setDraftBinding('module.proxy', '')
    shortcutsStore.setDraftBinding('module.traffic', 'Ctrl+1')
    shortcutsStore.setDraftGlobal('module.traffic', true)
    await shortcutsStore.saveDraft()
    await flush()
    // 旧组合注册被注销后按新动作重注册，闭包指向新动作
    expect(mocks.unregisterCalls).toEqual([{ combo: 'Ctrl+1' }])
    expect(mocks.registerCalls.filter((c) => c.combo === 'Ctrl+1')).toHaveLength(2)
  })

  it('records per-action registration failures without blocking others', async () => {
    mocks.registerFailures.add('Ctrl+4')
    shortcutsStore.setDraftGlobal('module.intruder', true)
    shortcutsStore.setDraftGlobal('module.decoder', true)
    await shortcutsStore.saveDraft()
    await flush()
    expect(shortcutsStore.globalErrorFor('module.intruder')).toContain('taken')
    expect(shortcutsStore.globalErrorFor('module.decoder')).toBe('')
    expect(mocks.registerCalls).toEqual([{ combo: 'Ctrl+5' }])
  })

  it('skips global registration when unsupported', async () => {
    mocks.globalSupported = false
    shortcutsStore.setDraftGlobal('module.proxy', true)
    await shortcutsStore.saveDraft()
    await flush()
    expect(mocks.registerCalls).toHaveLength(0)
    expect(shortcutsStore.globalErrorFor('module.proxy')).toBe('')
  })
})

describe('shortcutsStore dispatcher', () => {
  beforeEach(async () => {
    await shortcutsStore.init()
  })

  it('dispatches matched combos and intercepts nothing otherwise', () => {
    navigationStore.openModule('decoder')
    const handler = keydownHandler()
    const matched = fakeKeyEvent({ code: 'Digit1', ctrlKey: true })
    handler(matched)
    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(matched.preventDefault).toHaveBeenCalled()
    expect(matched.stopPropagation).toHaveBeenCalled()

    navigationStore.openModule('decoder')
    const unmatched = fakeKeyEvent({ code: 'KeyQ', ctrlKey: true })
    handler(unmatched)
    expect(navigationStore.currentMenu.value).toBe('decoder')
    expect(unmatched.preventDefault).not.toHaveBeenCalled()
  })

  it('guards bare combos in editable targets but allows strong modifiers', () => {
    shortcutsStore.setDraftBinding('module.log', 'F9')
    shortcutsStore.setDraftBinding('proxy.toggleProxy', 'KeyP')
    void shortcutsStore.saveDraft()
    const handler = keydownHandler()

    const inputTarget = document.createElement('input')
    const bareInInput = fakeKeyEvent({ code: 'F9', target: inputTarget })
    handler(bareInInput)
    expect(bareInInput.preventDefault).not.toHaveBeenCalled()

    const strongInInput = fakeKeyEvent({ code: 'Digit1', ctrlKey: true, target: inputTarget })
    handler(strongInInput)
    expect(navigationStore.currentMenu.value).toBe('proxy')
    expect(strongInInput.preventDefault).toHaveBeenCalled()
  })

  it('pauses dispatch while the recorder is capturing', () => {
    navigationStore.openModule('decoder')
    const handler = keydownHandler()
    shortcutsStore.recordingActive.value = true
    handler(fakeKeyEvent({ code: 'Digit1', ctrlKey: true }))
    expect(navigationStore.currentMenu.value).toBe('decoder')
    shortcutsStore.recordingActive.value = false
    handler(fakeKeyEvent({ code: 'Digit1', ctrlKey: true }))
    expect(navigationStore.currentMenu.value).toBe('proxy')
  })

  it('dispatches plugin actions and toasts on failure', async () => {
    mocks.pluginList = [
      { id: 'p1', name: 'demo', actions: [{ id: 'ping', title: 'Ping', description: '' }] },
    ]
    await pluginsStore.load()
    shortcutsStore.setDraftBinding('p1::ping', 'Alt+P')
    await shortcutsStore.saveDraft()
    const handler = keydownHandler()
    handler(fakeKeyEvent({ code: 'KeyP', altKey: true }))
    await flush()
    expect(mocks.pluginActionCalls).toEqual([{ pluginId: 'p1', actionId: 'ping' }])
    expect(mocks.toastErrors).toHaveLength(0)

    mocks.pluginActionFailures.add('p1::ping')
    handler(fakeKeyEvent({ code: 'KeyP', altKey: true }))
    await flush()
    expect(mocks.toastErrors).toHaveLength(1)
  })

  it('skips orphan plugin bindings when dispatching', () => {
    shortcutsStore.setDraftBinding('ghost::gone', 'Alt+G')
    void shortcutsStore.saveDraft()
    const handler = keydownHandler()
    handler(fakeKeyEvent({ code: 'KeyG', altKey: true }))
    expect(mocks.pluginActionCalls).toHaveLength(0)
  })

  it('triggers global handler through to the same dispatch path', async () => {
    shortcutsStore.setDraftGlobal('module.settings', true)
    await shortcutsStore.saveDraft()
    await flush()
    navigationStore.openModule('decoder')
    const onPressed = mocks.registerHandlers.get('Ctrl+9')
    expect(onPressed).toBeDefined()
    onPressed!()
    await flush()
    expect(navigationStore.currentMenu.value).toBe('settings')
  })
})
