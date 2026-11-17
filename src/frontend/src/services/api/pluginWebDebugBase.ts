import type {
  PluginInfo,
  PluginOutputPage,
  PluginPassiveResult,
  PluginSourceView,
  PluginUiBundle
} from './pluginTypes'
import type { WebDebugTransport } from './webDebugTransport'

export abstract class PluginWebDebugBase {
  protected abstract pluginTransport(): WebDebugTransport

  forwardRequest(requestId: string, bodyDecoded?: boolean): Promise<any> {
    return this.pluginTransport().invoke('forward_intercepted_request', {
      request_id: requestId,
      bodyDecoded: bodyDecoded ?? null
    })
  }

  dropRequest(requestId: string): Promise<any> {
    return this.pluginTransport().invoke('drop_intercepted_request', { request_id: requestId })
  }

  modifyRequest(requestId: string, modifications: any): Promise<any> {
    return this.pluginTransport().invoke('modify_intercepted_request', {
      request_id: requestId,
      modifications
    })
  }

  async forwardAllRequests(): Promise<any> {
    const queue = await this.pluginTransport().invoke<any[]>('get_intercept_queue')
    for (const item of Array.isArray(queue) ? queue : []) {
      if (item?.id) await this.forwardRequest(String(item.id))
    }
    return { success: true }
  }

  async dropAllRequests(): Promise<any> {
    const queue = await this.pluginTransport().invoke<any[]>('get_intercept_queue')
    for (const item of Array.isArray(queue) ? queue : []) {
      if (item?.id) await this.dropRequest(String(item.id))
    }
    return { success: true }
  }

  listPlugins(): Promise<PluginInfo[]> {
    return this.pluginTransport().invoke('list_plugins')
  }

  addPlugin(path: string): Promise<PluginInfo> {
    return this.pluginTransport().invoke('add_plugin', { path })
  }

  removePlugin(id: string): Promise<boolean> {
    return this.pluginTransport().invoke('remove_plugin', { id })
  }

  setPluginEnabled(id: string, enabled: boolean): Promise<PluginInfo[]> {
    return this.pluginTransport().invoke('set_plugin_enabled', { id, enabled })
  }

  setPluginPriority(id: string, priority: number): Promise<PluginInfo[]> {
    return this.pluginTransport().invoke('set_plugin_priority', { id, priority })
  }

  reloadPlugin(id: string): Promise<PluginInfo> {
    return this.pluginTransport().invoke('reload_plugin', { id })
  }

  getPluginOutput(id: string, cursor?: number): Promise<PluginOutputPage> {
    return this.pluginTransport().invoke('get_plugin_output', { id, cursor: cursor ?? null })
  }

  async clearPluginOutput(id: string): Promise<void> {
    await this.pluginTransport().invoke('clear_plugin_output', { id })
  }

  getPluginSource(id: string): Promise<PluginSourceView> {
    return this.pluginTransport().invoke('get_plugin_source', { id })
  }

  getPluginConfig(id: string): Promise<Record<string, unknown>> {
    return this.pluginTransport().invoke('get_plugin_config', { id })
  }

  async setPluginConfig(id: string, config: Record<string, unknown>): Promise<void> {
    await this.pluginTransport().invoke('set_plugin_config', { id, config })
  }

  callPluginAction(id: string, action: string, payload?: unknown): Promise<unknown> {
    return this.pluginTransport().invoke('call_plugin_action', {
      id,
      action,
      payload: payload ?? null
    })
  }

  sendRequestToPlugin(id: string, action: string, requestId: number): Promise<unknown> {
    return this.pluginTransport().invoke('send_request_to_plugin', {
      id,
      action,
      requestId
    })
  }

  getPluginUi(id: string): Promise<PluginUiBundle> {
    return this.pluginTransport().invoke('get_plugin_ui', { id })
  }

  runPluginPassive(id: string, ids: number[]): Promise<PluginPassiveResult> {
    return this.pluginTransport().invoke('run_plugin_passive', { id, ids })
  }

  async logPluginUiMessage(id: string, message: string): Promise<void> {
    await this.pluginTransport().invoke('log_plugin_ui_message', { id, message })
  }
}
