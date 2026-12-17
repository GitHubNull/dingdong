import { invoke } from '@tauri-apps/api/core'

import type { SettingsScope } from './settingsTypes'
import type {
  EnvironmentImportOutcome,
  EnvironmentScriptTestResult,
  EnvVariable
} from './environmentTypes'

class EnvironmentTauriApiService {
  async exportYaml(): Promise<string> {
    return invoke<string>('environment_export_yaml')
  }

  async importYaml(
    yaml: string,
    scope: SettingsScope,
    targetEnvironmentId?: string | null
  ): Promise<EnvironmentImportOutcome> {
    return invoke<EnvironmentImportOutcome>('environment_import_yaml', {
      yaml,
      scope,
      targetEnvironmentId: targetEnvironmentId ?? null
    })
  }

  async testScript(source: string, variable: EnvVariable): Promise<EnvironmentScriptTestResult> {
    return invoke<EnvironmentScriptTestResult>('environment_test_script', { source, variable })
  }
}

export const environmentTauriApi = new EnvironmentTauriApiService()
