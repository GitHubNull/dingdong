import { invoke } from '@tauri-apps/api/core'

import {
  mapLogPage,
  mapLogRecordingStatus,
  mapLogSettings,
  type LogPage,
  type LogQueryParams,
  type LogRecordingStatus,
  type LogSettings
} from './logTypes'

function buildQueryInput(params: LogQueryParams) {
  return {
    afterId: params.afterId ?? null,
    limit: params.limit ?? null,
    levels: params.levels ?? null,
    fromMs: params.fromMs ?? null,
    toMs: params.toMs ?? null,
    query: params.query ?? null,
    caseSensitive: params.caseSensitive ?? null,
    useRegex: params.useRegex ?? null
  }
}

export const logTauriApi = {
  async getLogSettings(): Promise<LogSettings> {
    return mapLogSettings(await invoke('get_log_settings'))
  },

  async saveLogSettings(settings: Partial<LogSettings>): Promise<LogSettings> {
    return mapLogSettings(await invoke('save_log_settings', { input: settings }))
  },

  async setLogRecording(
    recording: boolean,
    durationMinutes: number | null
  ): Promise<LogRecordingStatus> {
    return mapLogRecordingStatus(
      await invoke('set_log_recording', { recording, durationMinutes })
    )
  },

  async getLogRecordingStatus(): Promise<LogRecordingStatus> {
    return mapLogRecordingStatus(await invoke('get_log_recording_status'))
  },

  async getLogs(params: LogQueryParams): Promise<LogPage> {
    return mapLogPage(await invoke('get_logs', { input: buildQueryInput(params) }))
  },

  async clearLogs(): Promise<void> {
    await invoke('clear_logs')
  }
}
