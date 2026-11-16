import { mockTauriApi } from './mockTauriApi'
import type { MockConfig, MockScriptTestRequest, MockScriptTestResult } from './mockTypes'
import { ProjectAdapterBase } from './projectAdapterBase'

export class MockAdapterBase extends ProjectAdapterBase {
  getMockConfig(): Promise<MockConfig> {
    return mockTauriApi.getConfig()
  }

  saveMockConfig(config: MockConfig): Promise<MockConfig> {
    return mockTauriApi.saveConfig(config)
  }

  loadMockScriptFile(path: string): Promise<string> {
    return mockTauriApi.loadScriptFile(path)
  }

  testMockScript(source: string, request: MockScriptTestRequest): Promise<MockScriptTestResult> {
    return mockTauriApi.testScript(source, request)
  }
}
