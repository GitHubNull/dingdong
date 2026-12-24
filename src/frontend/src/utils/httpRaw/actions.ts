import type { RequestItem } from '../../services/api'
import { ipcApiService } from '../../services/api/ipcApiService'
import { filenameStamp } from '@/stores/datetimeFormat'
import { formatFullHttpTransaction, formatHttpRequest } from './format'
import { i18n } from '@/i18n'

/**
 * 复制HTTP原始报文到剪贴板
 * @param request 请求对象
 * @param includeResponse 是否包含响应（默认true）
 */
export async function copyHttpRawToClipboard(request: RequestItem, includeResponse: boolean = true): Promise<void> {
  try {
    let content: string
    
    if (includeResponse) {
      content = formatFullHttpTransaction(request)
    } else {
      content = formatHttpRequest(request)
    }
    
    await navigator.clipboard.writeText(content)
  } catch (error) {
    console.error('复制HTTP原始报文失败:', error)
    throw new Error(i18n.global.t('request.raw.copyFail'))
  }
}

/**
 * 下载HTTP原始报文为文件
 * @param request 请求对象
 * @param includeResponse 是否包含响应（默认true）
 * @param filename 文件名（可选）
 */
export function downloadHttpRaw(request: RequestItem, includeResponse: boolean = true, filename?: string): Promise<string> {
  const content = includeResponse
    ? formatFullHttpTransaction(request)
    : formatHttpRequest(request)

  // 生成文件名（本机时区时间戳，格式随全局日期时间设置）
  const defaultFilename = `http_${request.method}_${request.host.replace(/[^a-zA-Z0-9]/g, '_')}_${filenameStamp()}.txt`
  const finalFilename = filename || defaultFilename

  return ipcApiService.saveBinaryFile(new TextEncoder().encode(content), {
    defaultPath: finalFilename,
    filters: [{ name: i18n.global.t('common.saveFile.txtFilter'), extensions: ['txt'] }]
  })
}
