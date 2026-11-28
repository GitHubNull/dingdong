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
import { ProxyAutoAdapterBase } from './proxyAutoAdapterBase'

export class SettingsAdapterBase extends ProxyAutoAdapterBase {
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
}