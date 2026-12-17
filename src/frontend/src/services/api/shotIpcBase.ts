import type { FileFilter, TextShotRenderRequest } from './apiTypes'
import { AuthzIpcApiBase } from './authzIpcBase'
import { i18n } from '@/i18n'

/** 截图相关 IPC：分段拼接、后端文本长图直出（文件/剪贴板） */
export abstract class ShotIpcApiBase extends AuthzIpcApiBase {
  async stitchPngChunks(chunks: Uint8Array[]): Promise<Uint8Array> {
    return this.ipcCall('system.stitchPngChunks', () => {
      const adapter = this.adapterOf()
      if (!adapter.stitchPngChunks) throw new Error(i18n.global.t('repeater.shot.stitchUnsupported'))
      return adapter.stitchPngChunks(chunks)
    })
  }

  /** 当前运行环境是否支持后端文本长图渲染（Tauri 桌面端） */
  supportsTextShotRender(): boolean {
    const adapter = this.adapterOf()
    return typeof adapter.renderTextShotFile === 'function'
      && typeof adapter.renderTextShotClipboard === 'function'
  }

  async saveFileDialog(
    data: string,
    options?: { defaultPath?: string; filters?: FileFilter[] }
  ): Promise<string> {
    return this.ipcCall('system.saveFileDialog', () => {
      const adapter = this.adapterOf()
      if (!adapter.saveFile) throw new Error(i18n.global.t('repeater.shot.stitchUnsupported'))
      return adapter.saveFile(data, options)
    })
  }

  async renderTextShotFile(path: string, request: TextShotRenderRequest): Promise<void> {
    await this.ipcCall('system.renderTextShotFile', () => {
      const adapter = this.adapterOf()
      if (!adapter.renderTextShotFile) throw new Error(i18n.global.t('repeater.shot.stitchUnsupported'))
      return adapter.renderTextShotFile(path, request)
    })
  }

  async renderTextShotClipboard(request: TextShotRenderRequest): Promise<void> {
    await this.ipcCall('system.renderTextShotClipboard', () => {
      const adapter = this.adapterOf()
      if (!adapter.renderTextShotClipboard) throw new Error(i18n.global.t('repeater.shot.stitchUnsupported'))
      return adapter.renderTextShotClipboard(request)
    })
  }
}
