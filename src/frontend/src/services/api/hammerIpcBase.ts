import type {
  HammerFinishedPayload,
  HammerIssuePayload,
  HammerLogPayload,
  HammerProgressPayload,
  HammerStartParams,
  HammerStatusPayload,
  HammerTemplate
} from './hammerTypes'
import { MockIpcApiBase } from './mockIpcBase'
import { i18n } from '@/i18n'

export abstract class HammerIpcApiBase extends MockIpcApiBase {
  listHammerTemplates(): Promise<HammerTemplate[]> {
    return this.ipcCall('hammer.templates', () => this.hammerCall<HammerTemplate[]>('listHammerTemplates'))
  }

  validateHammerScript(scriptText: string): Promise<void> {
    return this.ipcCall('hammer.validate', () => this.hammerCall<void>('validateHammerScript', scriptText))
  }

  startHammer(params: HammerStartParams): Promise<void> {
    return this.ipcCall('hammer.start', () => this.hammerCall<void>('startHammer', params))
  }

  stopHammer(): Promise<void> {
    return this.ipcCall('hammer.stop', () => this.hammerCall<void>('stopHammer'))
  }

  hammerStatus(): Promise<HammerStatusPayload> {
    return this.ipcCall('hammer.status', () => this.hammerCall<HammerStatusPayload>('hammerStatus'))
  }

  onHammerStatusChanged(callback: (data: HammerStatusPayload) => void): void {
    this.adapterOf().on('hammerStatusChanged', callback)
  }

  onHammerProgress(callback: (data: HammerProgressPayload) => void): void {
    this.adapterOf().on('hammerProgress', callback)
  }

  onHammerLog(callback: (data: HammerLogPayload) => void): void {
    this.adapterOf().on('hammerLog', callback)
  }

  onHammerIssue(callback: (data: HammerIssuePayload) => void): void {
    this.adapterOf().on('hammerIssue', callback)
  }

  onHammerFinished(callback: (data: HammerFinishedPayload) => void): void {
    this.adapterOf().on('hammerFinished', callback)
  }

  private hammerCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noHammerOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
