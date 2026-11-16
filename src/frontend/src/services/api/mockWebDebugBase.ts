import { normalizeMockConfig, type MockConfig } from './mockTypes'
import { ProjectWebDebugBase } from './projectWebDebugBase'

const WRITE_OPS = '调试桥仅支持查看 Mock 配置与脚本文件，保存/测试请使用桌面窗口'

export abstract class MockWebDebugBase extends ProjectWebDebugBase {
  async getMockConfig(): Promise<MockConfig> {
    return normalizeMockConfig(await this.wsTransport().invoke('get_mock_config'))
  }

  async loadMockScriptFile(path: string): Promise<string> {
    return this.wsTransport().invoke('load_mock_script_file', { path })
  }

  saveMockConfig(_config: MockConfig): Promise<MockConfig> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  testMockScript(): Promise<never> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
