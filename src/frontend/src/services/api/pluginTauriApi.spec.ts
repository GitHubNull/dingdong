import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn()
}))

import { invoke } from '@tauri-apps/api/core'
import {
  addPlugin,
  callPluginAction,
  getPluginOutput,
  listPlugins,
  logPluginUiMessage,
  runPluginPassive,
  sendRequestToPlugin,
  setPluginEnabled,
  setPluginPriority
} from './pluginTauriApi'

const mockedInvoke = vi.mocked(invoke)

describe('pluginTauriApi', () => {
  beforeEach(() => {
    mockedInvoke.mockReset()
  })

  it('list_plugins returns arrays only', async () => {
    mockedInvoke.mockResolvedValue([{ id: 'p1' }])
    await expect(listPlugins()).resolves.toEqual([{ id: 'p1' }])
    expect(invoke).toHaveBeenCalledWith('list_plugins')
    mockedInvoke.mockResolvedValue('oops')
    await expect(listPlugins()).resolves.toEqual([])
  })

  it('set_plugin_enabled passes id and enabled', async () => {
    mockedInvoke.mockResolvedValue([])
    await setPluginEnabled('p1', true)
    expect(invoke).toHaveBeenCalledWith('set_plugin_enabled', { id: 'p1', enabled: true })
  })

  it('set_plugin_priority passes numeric priority', async () => {
    mockedInvoke.mockResolvedValue([])
    await setPluginPriority('p1', 42)
    expect(invoke).toHaveBeenCalledWith('set_plugin_priority', { id: 'p1', priority: 42 })
  })

  it('get_plugin_output defaults cursor to null', async () => {
    mockedInvoke.mockResolvedValue({ entries: [], nextCursor: 0 })
    await getPluginOutput('p1')
    expect(invoke).toHaveBeenCalledWith('get_plugin_output', { id: 'p1', cursor: null })
    await getPluginOutput('p1', 7)
    expect(invoke).toHaveBeenCalledWith('get_plugin_output', { id: 'p1', cursor: 7 })
  })

  it('call_plugin_action defaults payload to null', async () => {
    mockedInvoke.mockResolvedValue({ ok: true })
    await callPluginAction('p1', 'scan')
    expect(invoke).toHaveBeenCalledWith('call_plugin_action', {
      id: 'p1',
      action: 'scan',
      payload: null
    })
  })

  it('run_plugin_passive passes id list', async () => {
    mockedInvoke.mockResolvedValue({ findings: [], errors: [], scanned: 0 })
    await runPluginPassive('p1', [1, 2])
    expect(invoke).toHaveBeenCalledWith('run_plugin_passive', { id: 'p1', ids: [1, 2] })
  })

  it('send_request_to_plugin passes id, action and requestId', async () => {
    mockedInvoke.mockResolvedValue({ ok: true, data: { taskId: 'abc123' } })
    await sendRequestToPlugin('p1', 'submitTask', 42)
    expect(invoke).toHaveBeenCalledWith('send_request_to_plugin', {
      id: 'p1',
      action: 'submitTask',
      requestId: 42
    })
  })

  it('add_plugin passes path', async () => {
    mockedInvoke.mockResolvedValue({ id: 'p1' })
    await addPlugin('/tmp/plugin')
    expect(invoke).toHaveBeenCalledWith('add_plugin', { path: '/tmp/plugin' })
  })

  it('log_plugin_ui_message passes id and message', async () => {
    mockedInvoke.mockResolvedValue(undefined)
    await logPluginUiMessage('p1', 'hello from ui')
    expect(invoke).toHaveBeenCalledWith('log_plugin_ui_message', {
      id: 'p1',
      message: 'hello from ui'
    })
  })
})

describe('pluginBridge srcdoc', () => {
  it('injects bridge client, css and js into html shell', async () => {
    const { buildPluginSrcdoc } = await import('../pluginBridge')
    const doc = buildPluginSrcdoc({
      html: '<html><head></head><body><h1>hi</h1></body></html>',
      css: 'h1{color:red}',
      js: 'console.log(1)'
    })
    expect(doc).toContain('window.dingdong')
    expect(doc).toContain('<style>h1{color:red}</style>')
    expect(doc).toContain('console.log(1)')
    expect(doc.indexOf('dingdong-plugin:hello')).toBeGreaterThan(-1)
  })

  it('appends to bare html without head/body tags', async () => {
    const { buildPluginSrcdoc } = await import('../pluginBridge')
    const doc = buildPluginSrcdoc({ html: '<p>x</p>' })
    expect(doc).toContain('window.dingdong')
    expect(doc).toContain('<p>x</p>')
  })
})
