import { invoke } from '@tauri-apps/api/core'

import type {
  ProxyAutoConfig,
  ProxyAutoTestInput,
  ProxyAutoTestOutput
} from './proxyAutoTypes'

/**
 * 代理自动化特性 API（仿 interceptTauriApi 先例独立成文件）。
 * 无新增事件，initialize 由 TauriAdapter.connect 统一触发，无需自持。
 */
export const proxyAutoTauriApi = {
  getConfig(): Promise<ProxyAutoConfig> {
    return invoke<ProxyAutoConfig>('get_proxy_auto_config')
  },

  setConfig(config: ProxyAutoConfig): Promise<ProxyAutoConfig> {
    return invoke<ProxyAutoConfig>('set_proxy_auto_config', { config })
  },

  testRule(input: ProxyAutoTestInput): Promise<ProxyAutoTestOutput> {
    return invoke<ProxyAutoTestOutput>('proxy_auto_test_rule', { input })
  },

  loadFile(path: string): Promise<ProxyAutoConfig> {
    return invoke<ProxyAutoConfig>('proxy_auto_load_file', { path })
  },

  saveFile(path: string, config: ProxyAutoConfig): Promise<void> {
    return invoke<void>('proxy_auto_save_file', { path, config })
  }
}
