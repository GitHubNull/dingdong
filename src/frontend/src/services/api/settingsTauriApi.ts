import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { StartupCompletion, StartupInitProgress, StartupSnapshot } from './startupTypes'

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

/** 设置通信层（仿 filterTauriApi 先例独立成文件，避免 tauriApi.ts 触及行数上限）。 */
export const settingsTauriApi = {
  getStartupInitState(): Promise<StartupSnapshot> {
    return invoke('get_startup_init_state')
  },
  notifyStartupInitState(payload: StartupInitProgress): Promise<void> {
    return invoke('notify_startup_init_state', { payload })
  },
  finishStartupSplash(payload: StartupCompletion): Promise<void> {
    return invoke('finish_startup_splash', { style: payload.style, muted: payload.muted })
  },
  listenStartupInit(callback: (payload: StartupInitProgress) => void): Promise<() => void> {
    return listen<StartupInitProgress>('startup:init-progress', (event) => callback(event.payload))
  },
  listenStartupFinished(callback: (payload: StartupCompletion) => void): Promise<() => void> {
    return listen<StartupCompletion>('startup:splash-finished', (event) => callback(event.payload))
  },
  getUiSettings(): Promise<UiSettings> {
    return invoke<UiSettings>('get_ui_settings')
  },

  saveUiSettings(settings: UiSettings): Promise<UiSettings> {
    return invoke<UiSettings>('save_ui_settings', { settings })
  },

  getShortcuts(): Promise<ShortcutsData> {
    return invoke<ShortcutsData>('get_shortcuts')
  },

  saveShortcuts(data: ShortcutsData): Promise<ShortcutsData> {
    return invoke<ShortcutsData>('save_shortcuts', { data })
  },

  getScopedSettings(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return invoke<ScopedSettingsDto>('get_scoped_settings', { kind })
  },

  saveScopedSettings(
    kind: ScopedKind,
    scope: SettingsScope,
    config: unknown
  ): Promise<ScopedSettingsDto> {
    return invoke<ScopedSettingsDto>('save_scoped_settings', { kind, scope, config })
  },

  clearScopedProject(kind: ScopedKind): Promise<ScopedSettingsDto> {
    return invoke<ScopedSettingsDto>('clear_scoped_project', { kind })
  },

  exportSettings(path: string, scope: SettingsExportScope): Promise<SettingsExportResult> {
    return invoke<SettingsExportResult>('export_settings', { path, scope })
  },

  /** 仅选择保存路径（复用既有 save_file_dialog），内容由后端 export_settings 组装写入。 */
  pickSavePath(defaultFilename: string): Promise<string> {
    return invoke<string>('save_file_dialog', {
      defaultFilename,
      filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
    })
  },

  importSettings(path: string): Promise<SettingsImportResult> {
    return invoke<SettingsImportResult>('import_settings', { path })
  }
}