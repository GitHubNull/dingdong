import type { RequestItem } from '../../services/api'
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
export function downloadHttpRaw(request: RequestItem, includeResponse: boolean = true, filename?: string): void {
  try {
    let content: string
    
    if (includeResponse) {
      content = formatFullHttpTransaction(request)
    } else {
      content = formatHttpRequest(request)
    }
    
    // 生成文件名
    const defaultFilename = `http_${request.method}_${request.host.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.txt`
    const finalFilename = filename || defaultFilename
    
    // 创建Blob并下载
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    
    const a = document.createElement('a')
    a.href = url
    a.download = finalFilename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    
    // 清理URL对象
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('下载HTTP原始报文失败:', error)
    throw new Error(i18n.global.t('request.raw.downloadFail'))
  }
}
