import { logTauriApi } from './logTauriApi'
import type { LogPage, LogQueryParams, LogRecordingStatus, LogSettings } from './logTypes'
import { PluginAdapterBase } from './pluginAdapterBase'

export class LogAdapterBase extends PluginAdapterBase {
  getLogSettings(): Promise<LogSettings> {
    return logTauriApi.getLogSettings()
  }

  saveLogSettings(settings: Partial<LogSettings>): Promise<LogSettings> {
    return logTauriApi.saveLogSettings(settings)
  }

  setLogRecording(
    recording: boolean,
    durationMinutes: number | null
  ): Promise<LogRecordingStatus> {
    return logTauriApi.setLogRecording(recording, durationMinutes)
  }

  getLogRecordingStatus(): Promise<LogRecordingStatus> {
    return logTauriApi.getLogRecordingStatus()
  }

  getLogs(params: LogQueryParams): Promise<LogPage> {
    return logTauriApi.getLogs(params)
  }

  clearLogs(): Promise<void> {
    return logTauriApi.clearLogs()
  }
}
