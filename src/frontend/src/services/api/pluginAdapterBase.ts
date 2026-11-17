import type {
  PluginInfo,
  PluginOutputPage,
  PluginPassiveResult,
  PluginSourceView,
  PluginUiBundle
} from './pluginTypes'
import * as pluginApi from './pluginTauriApi'

export class PluginAdapterBase {
  listPlugins(): Promise<PluginInfo[]> {
    return pluginApi.listPlugins()
  }

  addPlugin(path: string): Promise<PluginInfo> {
    return pluginApi.addPlugin(path)
  }

  removePlugin(id: string): Promise<boolean> {
    return pluginApi.removePlugin(id)
  }

  setPluginEnabled(id: string, enabled: boolean): Promise<PluginInfo[]> {
    return pluginApi.setPluginEnabled(id, enabled)
  }

  setPluginPriority(id: string, priority: number): Promise<PluginInfo[]> {
    return pluginApi.setPluginPriority(id, priority)
  }

  reloadPlugin(id: string): Promise<PluginInfo> {
    return pluginApi.reloadPlugin(id)
  }

  getPluginOutput(id: string, cursor?: number): Promise<PluginOutputPage> {
    return pluginApi.getPluginOutput(id, cursor)
  }

  clearPluginOutput(id: string): Promise<void> {
    return pluginApi.clearPluginOutput(id)
  }

  getPluginSource(id: string): Promise<PluginSourceView> {
    return pluginApi.getPluginSource(id)
  }

  getPluginConfig(id: string): Promise<Record<string, unknown>> {
    return pluginApi.getPluginConfig(id)
  }

  setPluginConfig(id: string, config: Record<string, unknown>): Promise<void> {
    return pluginApi.setPluginConfig(id, config)
  }

  callPluginAction(id: string, action: string, payload?: unknown): Promise<unknown> {
    return pluginApi.callPluginAction(id, action, payload)
  }

  sendRequestToPlugin(id: string, action: string, requestId: number): Promise<unknown> {
    return pluginApi.sendRequestToPlugin(id, action, requestId)
  }

  getPluginUi(id: string): Promise<PluginUiBundle> {
    return pluginApi.getPluginUi(id)
  }

  runPluginPassive(id: string, ids: number[]): Promise<PluginPassiveResult> {
    return pluginApi.runPluginPassive(id, ids)
  }

  logPluginUiMessage(id: string, message: string): Promise<void> {
    return pluginApi.logPluginUiMessage(id, message)
  }
}
