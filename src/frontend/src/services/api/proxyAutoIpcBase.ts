import type {
  ProxyAutoConfig,
  ProxyAutoTestInput,
  ProxyAutoTestOutput
} from './proxyAutoTypes'
import { HammerIpcApiBase } from './hammerIpcBase'
import { i18n } from '@/i18n'

export abstract class ProxyAutoIpcApiBase extends HammerIpcApiBase {
  getProxyAutoConfig(): Promise<ProxyAutoConfig> {
    return this.ipcCall('proxyAuto.config', () => this.proxyAutoCall('getProxyAutoConfig'))
  }

  setProxyAutoConfig(config: ProxyAutoConfig): Promise<ProxyAutoConfig> {
    return this.ipcCall('proxyAuto.setConfig', () => {
      const adapter = this.adapterOf()
      if (!adapter.setProxyAutoConfig) {
        throw new Error(i18n.global.t('common.api.proxyAutoWriteOnly'))
      }
      return adapter.setProxyAutoConfig(config)
    })
  }

  proxyAutoTestRule(input: ProxyAutoTestInput): Promise<ProxyAutoTestOutput> {
    return this.ipcCall('proxyAuto.testRule', () => this.proxyAutoCall('proxyAutoTestRule', input))
  }

  proxyAutoLoadFile(path: string): Promise<ProxyAutoConfig> {
    return this.ipcCall('proxyAuto.loadFile', () => this.proxyAutoCall('proxyAutoLoadFile', path))
  }

  proxyAutoSaveFile(path: string, config: ProxyAutoConfig): Promise<void> {
    return this.ipcCall('proxyAuto.saveFile', () => {
      const adapter = this.adapterOf()
      if (!adapter.proxyAutoSaveFile) {
        throw new Error(i18n.global.t('common.api.proxyAutoWriteOnly'))
      }
      return adapter.proxyAutoSaveFile(path, config)
    })
  }

  private proxyAutoCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as unknown as Record<string, unknown>
    const fn = adapter[method]
    if (typeof fn !== 'function') {
      throw new Error(i18n.global.t('common.api.noProxyAutoOp', { method }))
    }
    return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
  }
}
