import type { SettingsScope } from './settingsTypes'
import type {
  EnvironmentImportOutcome,
  EnvironmentScriptTestResult,
  EnvVariable
} from './environmentTypes'
import { ShotIpcApiBase } from './shotIpcBase'
import { i18n } from '@/i18n'

export abstract class EnvironmentIpcApiBase extends ShotIpcApiBase {
  environmentExportYaml(): Promise<string> {
    return this.environmentCall('environment.exportYaml', 'environmentExportYaml')
  }

  environmentImportYaml(
    yaml: string,
    scope: SettingsScope,
    targetEnvironmentId?: string | null
  ): Promise<EnvironmentImportOutcome> {
    return this.environmentCall(
      'environment.importYaml',
      'environmentImportYaml',
      yaml,
      scope,
      targetEnvironmentId ?? null
    )
  }

  environmentTestScript(
    source: string,
    variable: EnvVariable
  ): Promise<EnvironmentScriptTestResult> {
    return this.environmentCall(
      'environment.testScript',
      'environmentTestScript',
      source,
      variable
    )
  }

  private environmentCall<T>(operation: string, method: string, ...args: unknown[]): Promise<T> {
    return this.ipcCall(operation, () => {
      const adapter = this.adapterOf() as unknown as Record<string, unknown>
      const fn = adapter[method]
      if (typeof fn !== 'function') {
        throw new Error(i18n.global.t('environment.api.noEnvironmentOp', { method }))
      }
      return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
    })
  }
}
