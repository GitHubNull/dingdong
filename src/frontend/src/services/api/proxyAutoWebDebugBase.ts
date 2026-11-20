import type {
  ProxyAutoConfig,
  ProxyAutoTestInput,
  ProxyAutoTestOutput
} from './proxyAutoTypes'
import { HammerWebDebugBase } from './hammerWebDebugBase'
import { i18n } from '@/i18n'

const WRITE_OPS = i18n.global.t('common.api.proxyAutoWriteOnly')

/**
 * 调试桥白名单只含 get_proxy_auto_config / proxy_auto_test_rule / proxy_auto_load_file；
 * set/save 为写操作按项目政策排除。
 */
export abstract class ProxyAutoWebDebugBase extends HammerWebDebugBase {
  async getProxyAutoConfig(): Promise<ProxyAutoConfig> {
    return this.wsTransport().invoke('get_proxy_auto_config')
  }

  async proxyAutoTestRule(input: ProxyAutoTestInput): Promise<ProxyAutoTestOutput> {
    return this.wsTransport().invoke('proxy_auto_test_rule', { input })
  }

  async proxyAutoLoadFile(path: string): Promise<ProxyAutoConfig> {
    return this.wsTransport().invoke('proxy_auto_load_file', { path })
  }

  setProxyAutoConfig(_config: ProxyAutoConfig): Promise<ProxyAutoConfig> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  proxyAutoSaveFile(_path: string, _config: ProxyAutoConfig): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
