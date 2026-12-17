import { environmentTauriApi } from './environmentTauriApi'
import type { SettingsScope } from './settingsTypes'
import type {
  EnvironmentImportOutcome,
  EnvironmentScriptTestResult,
  EnvVariable
} from './environmentTypes'
import { AuthzAdapterBase } from './authzAdapterBase'

export class EnvironmentAdapterBase extends AuthzAdapterBase {
  environmentExportYaml(): Promise<string> {
    return environmentTauriApi.exportYaml()
  }

  environmentImportYaml(
    yaml: string,
    scope: SettingsScope,
    targetEnvironmentId?: string | null
  ): Promise<EnvironmentImportOutcome> {
    return environmentTauriApi.importYaml(yaml, scope, targetEnvironmentId)
  }

  environmentTestScript(
    source: string,
    variable: EnvVariable
  ): Promise<EnvironmentScriptTestResult> {
    return environmentTauriApi.testScript(source, variable)
  }
}
