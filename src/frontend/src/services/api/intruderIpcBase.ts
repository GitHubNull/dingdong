import type {
  IntruderFinishedPayload,
  IntruderProgressPayload,
  IntruderRunConfig
} from './intruderTypes'
import { NetworkIpcApiBase } from './networkIpcBase'
import { i18n } from '@/i18n' 

export abstract class IntruderIpcApiBase extends NetworkIpcApiBase {
  intruderRun(config: IntruderRunConfig): Promise<void> {
    return this.ipcCall('intruder.run', () => this.intruderCall<void>('intruderRun', config))
  }

  intruderPause(attackId: string): Promise<void> {
    return this.ipcCall('intruder.pause', () => this.intruderCall<void>('intruderPause', attackId))
  }

  intruderResume(attackId: string): Promise<void> {
    return this.ipcCall('intruder.resume', () => this.intruderCall<void>('intruderResume', attackId))
  }

  intruderStop(attackId: string): Promise<void> {
    return this.ipcCall('intruder.stop', () => this.intruderCall<void>('intruderStop', attackId))
  }

  onIntruderProgress(callback: (data: IntruderProgressPayload) => void): void {
    this.adapterOf().on('intruderProgress', callback)
  }

  onIntruderFinished(callback: (data: IntruderFinishedPayload) => void): void {
    this.adapterOf().on('intruderFinished', callback)
  }

  private intruderCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as any
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noIntruderOp', { method }))
    return fn.apply(adapter, args) as Promise<T>
  }
}
