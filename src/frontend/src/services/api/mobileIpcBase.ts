import type { AdbInstallResult, ProxyQrPayload } from './mobileTypes'
import { IntruderIpcApiBase } from './intruderIpcBase'

export abstract class MobileIpcApiBase extends IntruderIpcApiBase {
  getLanAddresses(): Promise<string[]> {
    return this.ipcCall('mobile.lanAddresses', () => this.mobileCall<string[]>('getLanAddresses'))
  }

  getProxyQrPayload(): Promise<ProxyQrPayload> {
    return this.ipcCall('mobile.qrPayload', () => this.mobileCall<ProxyQrPayload>('getProxyQrPayload'))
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
    if (typeof fn !== 'function') throw new Error(`适配器不支持移动端操作 ${method}`)
    return (fn as (...callArgs: unknown[]) => Promise<T>).apply(adapter, args)
  }
}
