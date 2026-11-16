import { invoke } from '@tauri-apps/api/core'

import {
  normalizeMockConfig,
  type MockConfig,
  type MockScriptTestRequest,
  type MockScriptTestResult
} from './mockTypes'

class MockTauriApiService {
  async getConfig(): Promise<MockConfig> {
    return normalizeMockConfig(await invoke('get_mock_config'))
  }

  async saveConfig(config: MockConfig): Promise<MockConfig> {
    return normalizeMockConfig(await invoke('save_mock_config', { config }))
  }

  async loadScriptFile(path: string): Promise<string> {
    return invoke<string>('load_mock_script_file', { path })
  }

  async testScript(source: string, request: MockScriptTestRequest): Promise<MockScriptTestResult> {
    return invoke<MockScriptTestResult>('test_mock_script', { source, request })
  }
}

export const mockTauriApi = new MockTauriApiService()
