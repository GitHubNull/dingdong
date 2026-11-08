import type { LogPage, LogQueryParams, LogRecordingStatus, LogSettings } from './logTypes'
import {
  mapLogPage,
  mapLogRecordingStatus,
  mapLogSettings
} from './logTypes'
import { PluginWebDebugBase } from './pluginWebDebugBase'
import { i18n } from '@/i18n'

const WRITE_OPS = i18n.global.t('common.api.logWriteOnly')

export abstract class LogWebDebugBase extends PluginWebDebugBase {
  async getLogSettings(): Promise<LogSettings> {
    return mapLogSettings(await this.pluginTransport().invoke('get_log_settings'))
  }

  async getLogRecordingStatus(): Promise<LogRecordingStatus> {
    return mapLogRecordingStatus(
      await this.pluginTransport().invoke('get_log_recording_status')
    )
  }

  async getLogs(params: LogQueryParams): Promise<LogPage> {
    return mapLogPage(await this.pluginTransport().invoke('get_logs', { input: params ?? {} }))
  }

  saveLogSettings(_settings: Partial<LogSettings>): Promise<LogSettings> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  setLogRecording(
    _recording: boolean,
    _durationMinutes: number | null
  ): Promise<LogRecordingStatus> {
    return Promise.reject(new Error(WRITE_OPS))
  }

  clearLogs(): Promise<void> {
    return Promise.reject(new Error(WRITE_OPS))
  }
}
