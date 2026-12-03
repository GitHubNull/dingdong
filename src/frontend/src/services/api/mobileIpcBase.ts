import type { AdbInstallResult, ProxyQrPayload } from './mobileTypes'
import { IntruderIpcApiBase } from './intruderIpcBase'
import { i18n } from '@/i18n'

export abstract class MobileIpcApiBase extends IntruderIpcApiBase {
  getLanAddresses(): Promise<string[]> {
    return this.ipcCall('mobile.lanAddresses', () => this.mobileCall<string[]>('getLanAddresses'))
  }

  getProxyQrPayload(): Promise<ProxyQrPayload> {
    return this.ipcCall('mobile.qrPayload', () => this.mobileCall<ProxyQrPayload>('getProxyQrPayload'))
  }

  regenerateMobileNickname(style?: string): Promise<ProxyQrPayload> {
    return this.ipcCall('mobile.regenerateNickname', () =>
      this.mobileCall<ProxyQrPayload>('regenerateMobileNickname', style)
    )
  }

  getCaPem(): Promise<string> {
    return this.ipcCall('mobile.caPem', () => this.mobileCall<string>('getCaPem'))
  }

  mobileAdbInstallCa(): Promise<AdbInstallResult> {
    return this.ipcCall('mobile.adbInstallCa', () =>
      this.mobileCall<AdbInstallResult>('mobileAdbInstallCa')
    )
  }

  private mobileCall<T>(method: string, ...args: unknown[]): Promise<T> {
    const adapter = this.adapterOf() as unknown as Record<string, unknown>
    const fn = adapter[method]
    if (typeof fn !== 'function') throw new Error(i18n.global.t('common.api.noMobileOp', { method }))
    return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
  }
}
