import { invoke } from '@tauri-apps/api/core'
import type {
  PluginInfo,
  PluginOutputPage,
  PluginPassiveResult,
  PluginSourceView,
  PluginUiBundle
} from './pluginTypes'

export async function listPlugins(): Promise<PluginInfo[]> {
  const rows = await invoke<PluginInfo[]>('list_plugins')
  return Array.isArray(rows) ? rows : []
}

export async function addPlugin(path: string): Promise<PluginInfo> {
  return invoke<PluginInfo>('add_plugin', { path })
}

export async function removePlugin(id: string): Promise<boolean> {
  return invoke<boolean>('remove_plugin', { id })
}

export async function setPluginEnabled(id: string, enabled: boolean): Promise<PluginInfo[]> {
  return invoke<PluginInfo[]>('set_plugin_enabled', { id, enabled })
}

export async function setPluginPriority(id: string, priority: number): Promise<PluginInfo[]> {
  return invoke<PluginInfo[]>('set_plugin_priority', { id, priority })
}

export async function reloadPlugin(id: string): Promise<PluginInfo> {
  return invoke<PluginInfo>('reload_plugin', { id })
}

export async function getPluginOutput(id: string, cursor?: number): Promise<PluginOutputPage> {
  return invoke<PluginOutputPage>('get_plugin_output', { id, cursor: cursor ?? null })
}

export async function clearPluginOutput(id: string): Promise<void> {
  await invoke('clear_plugin_output', { id })
}

export async function getPluginSource(id: string): Promise<PluginSourceView> {
  return invoke<PluginSourceView>('get_plugin_source', { id })
}

export async function getPluginConfig(id: string): Promise<Record<string, unknown>> {
  return invoke<Record<string, unknown>>('get_plugin_config', { id })
}

export async function setPluginConfig(id: string, config: Record<string, unknown>): Promise<void> {
  await invoke('set_plugin_config', { id, config })
}

export async function callPluginAction(
  id: string,
  action: string,
  payload?: unknown
): Promise<unknown> {
  return invoke('call_plugin_action', { id, action, payload: payload ?? null })
}

export async function sendRequestToPlugin(
  id: string,
  action: string,
  requestId: number
): Promise<unknown> {
  return invoke('send_request_to_plugin', { id, action, requestId })
}

export async function getPluginUi(id: string): Promise<PluginUiBundle> {
  return invoke<PluginUiBundle>('get_plugin_ui', { id })
}

export async function runPluginPassive(id: string, ids: number[]): Promise<PluginPassiveResult> {
  return invoke<PluginPassiveResult>('run_plugin_passive', { id, ids })
}

export async function logPluginUiMessage(id: string, message: string): Promise<void> {
  await invoke('log_plugin_ui_message', { id, message })
}
