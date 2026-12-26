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
import { settingsTauriApi } from './settingsTauriApi'
import { cliTauriApi } from './cliTauriApi'
import type { CliSettingsInput, CliSettingsView, GenerateCliTokenResult } from './cliTypes'
import type { StartupCompletion, StartupInitProgress, StartupSnapshot } from './startupTypes'
import { ProxyAutoAdapterBase } from './proxyAutoAdapterBase'

export class SettingsAdapterBase extends ProxyAutoAdapterBase {
  getStartupInitState(): Promise<StartupSnapshot> {
    return settingsTauriApi.getStartupInitState()
  }
  notifyStartupInitState(payload: StartupInitProgress): Promise<void> {
    return settingsTauriApi.notifyStartupInitState(payload)
  }
  finishStartupSplash(payload: StartupCompletion): Promise<void> {
    return settingsTauriApi.finishStartupSplash(payload)
  }
  listenStartupInit(callback: (payload: StartupInitProgress) => void): Promise<() => void> {
    return settingsTauriApi.listenStartupInit(callback)
  }
  listenStartupFinished(callback: (payload: StartupCompletion) => void): Promise<() => void> {
    return settingsTauriApi.listenStartupFinished(callback)
  }
  getUiSettings(): Promise<UiSettings> {
    return settingsTauriApi.getUiSettings()
  }

  saveUiSettings(settings: UiSettings): Promise<UiSettings> {
    return settingsTauriApi.saveUiSettings(settings)
  }

  getShortcuts(): Promise<ShortcutsData> {
    return settingsTauriApi.getShortcuts()
  }

  saveShortcuts(data: ShortcutsData): Promise<ShortcutsData> {
    return settingsTauriApi.saveShortcuts(data)
  }

  getScopedSettings(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return settingsTauriApi.getScopedSettings(kind)
  }

  saveScopedSettings(
    kind: ScopedKind,
    scope: SettingsScope,
    config: unknown
  ): Promise<ScopedSettingsDto> {
    return settingsTauriApi.saveScopedSettings(kind, scope, config)
  }

  clearScopedProject(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return settingsTauriApi.clearScopedProject(kind)
  }

  exportSettings(path: string, scope: SettingsExportScope): Promise<SettingsExportResult> {
    return settingsTauriApi.exportSettings(path, scope)
  }

  pickSettingsSavePath(defaultFilename: string): Promise<string> {
    return settingsTauriApi.pickSavePath(defaultFilename)
  }

  importSettings(path: string): Promise<SettingsImportResult> {
    return settingsTauriApi.importSettings(path)
  }

  getCliSettings(): Promise<CliSettingsView> {
    return cliTauriApi.getCliSettings()
  }

  saveCliSettings(settings: CliSettingsInput): Promise<CliSettingsView> {
    return cliTauriApi.saveCliSettings(settings)
  }

  generateCliToken(): Promise<GenerateCliTokenResult> {
    return cliTauriApi.generateCliToken()
  }

  getCliToken(): Promise<string> {
    return cliTauriApi.getCliToken()
  }
}