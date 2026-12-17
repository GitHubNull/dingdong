import type { SettingsScope } from './settingsTypes'
import type {
  EnvironmentImportOutcome,
  EnvironmentScriptTestResult,
  EnvVariable
} from './environmentTypes'
import { AuthzWebDebugBase } from './authzWebDebugBase'

const IMPORT_WRITE = '调试桥不支持导入环境变量配置，请使用桌面窗口'

export abstract class EnvironmentWebDebugBase extends AuthzWebDebugBase {
  async environmentExportYaml(): Promise<string> {
    return this.wsTransport().invoke('environment_export_yaml')
  }

  environmentImportYaml(
    _yaml: string,
    _scope: SettingsScope,
    _targetEnvironmentId?: string | null
  ): Promise<EnvironmentImportOutcome> {
    return Promise.reject(new Error(IMPORT_WRITE))
  }

  async environmentTestScript(
    source: string,
    variable: EnvVariable
  ): Promise<EnvironmentScriptTestResult> {
    return this.wsTransport().invoke('environment_test_script', { source, variable })
  }
}
