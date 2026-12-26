import type {
  ScopedKind,
  ScopedSettingsDto,
  SettingsExportResult,
  SettingsExportScope,
  SettingsImportResult,
  SettingsScope,
  ShortcutsData,
  UiSettings
} from './settingsTypes'
import { ProxyAutoIpcApiBase } from './proxyAutoIpcBase'
import type { CliSettingsInput, CliSettingsView, GenerateCliTokenResult } from './cliTypes'
import type { StartupCompletion, StartupInitProgress, StartupSnapshot } from './startupTypes'
import { i18n } from '@/i18n'

export abstract class SettingsIpcApiBase extends ProxyAutoIpcApiBase {
  getStartupInitState(): Promise<StartupSnapshot> {
    return this.settingsCall('startup.getState', 'getStartupInitState')
  }
  notifyStartupInitState(payload: StartupInitProgress): Promise<void> {
    return this.settingsCall('startup.notifyInit', 'notifyStartupInitState', payload)
  }
  finishStartupSplash(payload: StartupCompletion): Promise<void> {
    return this.settingsCall('startup.finish', 'finishStartupSplash', payload)
  }
  listenStartupInit(callback: (payload: StartupInitProgress) => void): Promise<() => void> {
    return this.settingsCall('startup.listenInit', 'listenStartupInit', callback)
  }
  listenStartupFinished(callback: (payload: StartupCompletion) => void): Promise<() => void> {
    return this.settingsCall('startup.listenFinished', 'listenStartupFinished', callback)
  }
  getUiSettings(): Promise<UiSettings> {
    return this.settingsCall('settings.getUi', 'getUiSettings')
  }

  saveUiSettings(settings: UiSettings): Promise<UiSettings> {
    return this.settingsCall('settings.saveUi', 'saveUiSettings', settings)
  }

  getShortcuts(): Promise<ShortcutsData> {
    return this.settingsCall('settings.getShortcuts', 'getShortcuts')
  }

  saveShortcuts(data: ShortcutsData): Promise<ShortcutsData> {
    return this.settingsCall('settings.saveShortcuts', 'saveShortcuts', data)
  }

  getScopedSettings(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return this.settingsCall('settings.getScoped', 'getScopedSettings', kind)
  }

  saveScopedSettings(
    kind: ScopedKind,
    scope: SettingsScope,
    config: unknown
  ): Promise<ScopedSettingsDto> {
    return this.settingsCall('settings.saveScoped', 'saveScopedSettings', kind, scope, config)
  }

  clearScopedProject(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return this.settingsCall('settings.clearProject', 'clearScopedProject', kind)
  }

  exportSettings(path: string, scope: SettingsExportScope): Promise<SettingsExportResult> {
    return this.settingsCall('settings.export', 'exportSettings', path, scope)
  }

  pickSettingsSavePath(defaultFilename: string): Promise<string> {
    return this.settingsCall('settings.pickSavePath', 'pickSettingsSavePath', defaultFilename)
  }

  importSettings(path: string): Promise<SettingsImportResult> {
    return this.settingsCall('settings.import', 'importSettings', path)
  }

  getCliSettings(): Promise<CliSettingsView> {
    return this.settingsCall('cli.getSettings', 'getCliSettings')
  }

  saveCliSettings(settings: CliSettingsInput): Promise<CliSettingsView> {
    return this.settingsCall('cli.saveSettings', 'saveCliSettings', settings)
  }

  generateCliToken(): Promise<GenerateCliTokenResult> {
    return this.settingsCall('cli.generateToken', 'generateCliToken')
  }

  getCliToken(): Promise<string> {
    return this.settingsCall('cli.getToken', 'getCliToken')
  }

  private settingsCall<T>(operation: string, method: string, ...args: unknown[]): Promise<T> {
    return this.ipcCall(operation, () => {
      const adapter = this.adapterOf() as unknown as Record<string, unknown>
      const fn = adapter[method]
      if (typeof fn !== 'function') {
        throw new Error(i18n.global.t('common.api.noSettingsOp', { method }))
      }
      return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
    })
  }
}