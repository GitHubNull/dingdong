import type { MockConfig, MockScriptTestRequest, MockScriptTestResult } from './mockTypes'
import { ProjectIpcApiBase } from './projectIpcBase'
import { i18n } from '@/i18n'

export abstract class MockIpcApiBase extends ProjectIpcApiBase {
  getMockConfig(): Promise<MockConfig> {
    return this.ipcCall('mock.config', () => this.mockCall('getMockConfig'))
  }

  saveMockConfig(config: MockConfig): Promise<MockConfig> {
    return this.ipcCall('mock.saveConfig', () => this.mockCall('saveMockConfig', config))
  }

  loadMockScriptFile(path: string): Promise<string> {
    return this.ipcCall('mock.loadScriptFile', () => this.mockCall('loadMockScriptFile', path))
  }

  testMockScript(source: string, request: MockScriptTestRequest): Promise<MockScriptTestResult> {
    return this.ipcCall('mock.testScript', () => this.mockCall('testMockScript', source, request))
  }

  private mockCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noMockOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
