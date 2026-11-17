import type { CommunicationAdapter } from './communicationAdapter'
import { i18n } from '@/i18n'
import type {
  PluginInfo,
  PluginOutputPage,
  PluginPassiveResult,
  PluginSourceView,
  PluginUiBundle
} from './pluginTypes'

export abstract class PluginIpcApiBase {
  protected abstract ipcCall<T>(operation: string, action: () => Promise<T>): Promise<T>
  protected abstract adapterOf(): CommunicationAdapter

  listPlugins(): Promise<PluginInfo[]> {
    return this.ipcCall('plugins.list', () => this.pluginCall('listPlugins'))
  }

  addPlugin(path: string): Promise<PluginInfo> {
    return this.ipcCall('plugins.add', () => this.pluginCall('addPlugin', path))
  }

  removePlugin(id: string): Promise<boolean> {
    return this.ipcCall('plugins.remove', () => this.pluginCall('removePlugin', id))
  }

  setPluginEnabled(id: string, enabled: boolean): Promise<PluginInfo[]> {
    return this.ipcCall('plugins.setEnabled', () =>
      this.pluginCall('setPluginEnabled', id, enabled)
    )
  }

  setPluginPriority(id: string, priority: number): Promise<PluginInfo[]> {
    return this.ipcCall('plugins.setPriority', () =>
      this.pluginCall('setPluginPriority', id, priority)
    )
  }

  reloadPlugin(id: string): Promise<PluginInfo> {
    return this.ipcCall('plugins.reload', () => this.pluginCall('reloadPlugin', id))
  }

  getPluginOutput(id: string, cursor?: number): Promise<PluginOutputPage> {
    return this.ipcCall('plugins.output', () => this.pluginCall('getPluginOutput', id, cursor))
  }

  clearPluginOutput(id: string): Promise<void> {
    return this.ipcCall('plugins.clearOutput', () => this.pluginCall('clearPluginOutput', id))
  }

  getPluginSource(id: string): Promise<PluginSourceView> {
    return this.ipcCall('plugins.source', () => this.pluginCall('getPluginSource', id))
  }

  getPluginConfig(id: string): Promise<Record<string, unknown>> {
    return this.ipcCall('plugins.getConfig', () => this.pluginCall('getPluginConfig', id))
  }

  setPluginConfig(id: string, config: Record<string, unknown>): Promise<void> {
    return this.ipcCall('plugins.setConfig', () =>
      this.pluginCall('setPluginConfig', id, config)
    )
  }

  callPluginAction(id: string, action: string, payload?: unknown): Promise<unknown> {
    return this.ipcCall('plugins.action', () =>
      this.pluginCall('callPluginAction', id, action, payload)
    )
  }

  sendRequestToPlugin(id: string, action: string, requestId: number): Promise<unknown> {
    return this.ipcCall('plugins.send', () =>
      this.pluginCall('sendRequestToPlugin', id, action, requestId)
    )
  }

  getPluginUi(id: string): Promise<PluginUiBundle> {
    return this.ipcCall('plugins.ui', () => this.pluginCall('getPluginUi', id))
  }

  runPluginPassive(id: string, ids: number[]): Promise<PluginPassiveResult> {
    return this.ipcCall('plugins.passive', () => this.pluginCall('runPluginPassive', id, ids))
  }

  logPluginUiMessage(id: string, message: string): Promise<void> {
    return this.ipcCall('plugins.logUiMessage', () => this.pluginCall('logPluginUiMessage', id, message))
  }

  onRequestUpdated(callback: (data: any) => void): void {
    this.adapterOf().on('requestUpdated', callback)
  }

  onPluginStatusChanged(callback: (data: any) => void): void {
    this.adapterOf().on('pluginStatusChanged', callback)
  }

  onPluginOutput(callback: (data: any) => void): void {
    this.adapterOf().on('pluginOutput', callback)
  }

  onPluginFinding(callback: (data: any) => void): void {
    this.adapterOf().on('pluginFinding', callback)
  }

  private pluginCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noPluginOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
