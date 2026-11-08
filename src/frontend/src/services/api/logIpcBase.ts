import type { CommunicationAdapter } from './communicationAdapter'
import type { LogPage, LogQueryParams, LogRecordingStatus, LogSettings } from './logTypes'
import { PluginIpcApiBase } from './pluginIpcBase'
import { i18n } from '@/i18n'

export abstract class LogIpcApiBase extends PluginIpcApiBase {
  protected abstract ipcCall<T>(operation: string, action: () => Promise<T>): Promise<T>
  protected abstract adapterOf(): CommunicationAdapter

  getLogSettings(): Promise<LogSettings> {
    return this.ipcCall('logs.getSettings', () => this.logCall('getLogSettings'))
  }

  saveLogSettings(settings: Partial<LogSettings>): Promise<LogSettings> {
    return this.ipcCall('logs.saveSettings', () => this.logCall('saveLogSettings', settings))
  }

  setLogRecording(
    recording: boolean,
    durationMinutes: number | null
  ): Promise<LogRecordingStatus> {
    return this.ipcCall('logs.setRecording', () =>
      this.logCall('setLogRecording', recording, durationMinutes)
    )
  }

  getLogRecordingStatus(): Promise<LogRecordingStatus> {
    return this.ipcCall('logs.recordingStatus', () => this.logCall('getLogRecordingStatus'))
  }

  getLogs(params: LogQueryParams): Promise<LogPage> {
    return this.ipcCall('logs.query', () => this.logCall('getLogs', params))
  }

  clearLogs(): Promise<void> {
    return this.ipcCall('logs.clear', () => this.logCall('clearLogs'))
  }

  private logCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noLogOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
