import { proxyAutoTauriApi } from './proxyAutoTauriApi'
import type {
  ProxyAutoConfig,
  ProxyAutoTestInput,
  ProxyAutoTestOutput
} from './proxyAutoTypes'
import { HammerAdapterBase } from './hammerAdapterBase'

export class ProxyAutoAdapterBase extends HammerAdapterBase {
  getProxyAutoConfig(): Promise<ProxyAutoConfig> {
    return proxyAutoTauriApi.getConfig()
  }

  setProxyAutoConfig(config: ProxyAutoConfig): Promise<ProxyAutoConfig> {
    return proxyAutoTauriApi.setConfig(config)
  }

  proxyAutoTestRule(input: ProxyAutoTestInput): Promise<ProxyAutoTestOutput> {
    return proxyAutoTauriApi.testRule(input)
  }

  proxyAutoLoadFile(path: string): Promise<ProxyAutoConfig> {
    return proxyAutoTauriApi.loadFile(path)
  }

  proxyAutoSaveFile(path: string, config: ProxyAutoConfig): Promise<void> {
    return proxyAutoTauriApi.saveFile(path, config)
  }
}
