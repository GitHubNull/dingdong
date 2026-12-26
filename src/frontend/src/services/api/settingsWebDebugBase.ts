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
import { ProxyAutoWebDebugBase } from './proxyAutoWebDebugBase'
import type { CliSettingsInput, CliSettingsView, GenerateCliTokenResult } from './cliTypes'
import { i18n } from '@/i18n'

const WRITE_OPS = i18n.global.t('common.api.settingsWriteOnly')

/**
 * 调试桥白名单只含 get_ui_settings / get_shortcuts / get_scoped_settings；
 * 保存、导入、导出与 CLI 设置（含远程 token）按项目政策排除。
 */
export abstract class SettingsWebDebugBase extends ProxyAutoWebDebugBase {
  async getUiSettings(): Promise<UiSettings> {
    return this.wsTransport().invoke('get_ui_settings')
  }

  async getShortcuts(): Promise<ShortcutsData> {
    return this.wsTransport().invoke('get_shortcuts')
  }

  async getScopedSettings(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return this.wsTransport().invoke('get_scoped_settings', { kind })
  }

  saveUiSettings(_settings: UiSettings): Promise<UiSettings> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveShortcuts(_data: ShortcutsData): Promise<ShortcutsData> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveScopedSettings(
    _kind: ScopedKind,
    _scope: SettingsScope,
    _config: unknown
  ): Promise<ScopedSettingsDto> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  clearScopedProject(_kind: ScopedKind): Promise<ScopedSettingsDto> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  exportSettings(_path: string, _scope: SettingsExportScope): Promise<SettingsExportResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  pickSettingsSavePath(_defaultFilename: string): Promise<string> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  importSettings(_path: string): Promise<SettingsImportResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  getCliSettings(): Promise<CliSettingsView> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  saveCliSettings(_settings: CliSettingsInput): Promise<CliSettingsView> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  generateCliToken(): Promise<GenerateCliTokenResult> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  getCliToken(): Promise<string> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}