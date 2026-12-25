import type { ComputedRef } from 'vue'
import type { RequestItem } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { copyHttpRawToClipboard, downloadHttpRaw } from '@/utils/httpRawFormatter'
import { absoluteUrl, requestTarget } from '@/utils/requestTarget'
import { buildCurlCommand } from '@/utils/curlCommand'
import { toast } from '@/composables/useToast'
import { useI18n } from 'vue-i18n'

/** 列表行 DTO 不含请求/响应正文与响应头（均为空壳），仅这类数据需要按 id 拉详情。 */
function looksLikeListSummary(request: RequestItem): boolean {
  return !request.requestBody
    && !request.requestBodyBase64
    && !request.responseBody
    && !request.responseBodyBase64
    && Object.keys(request.responseHeaders ?? {}).length === 0
}

/** 列表行先按 id 拉取详情合并；已带正文/响应的（含编辑器改过的）条目保持原样。 */
export async function resolveRequestDetail(request: RequestItem): Promise<RequestItem> {
  if (!looksLikeListSummary(request)) return request
  try {
    const detail = await ipcApiService.getRequestDetail(request.id)
    return detail ? { ...request, ...detail } : request
  } catch {
    return request
  }
}

const REQUESTS_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options'])

/** JSON 字符串字面量同时也是合法的 Python 字符串字面量（双引号 + 标准转义）。 */
function buildPythonRequest(request: RequestItem): string {
  const method = (request.method || 'GET').toUpperCase()
  const methodName = method.toLowerCase()
  const known = REQUESTS_METHODS.has(methodName)
  const headers = request.headers || {}
  const hasHeaders = Object.keys(headers).length > 0
  const body = request.requestBody ? String(request.requestBody) : ''

  let pythonCode = 'import requests\n\n'
  if (hasHeaders) {
    pythonCode += `headers = ${JSON.stringify(headers, null, 4)}\n\n`
  }

  const args: string[] = []
  if (!known) args.push(`    method=${JSON.stringify(method)}`)
  args.push(`    url=${JSON.stringify(absoluteUrl(request))}`)
  if (hasHeaders) args.push('    headers=headers')
  if (body) args.push(`    data=${JSON.stringify(body)}`)

  pythonCode += `response = ${known ? `requests.${methodName}` : 'requests.request'}(\n`
  pythonCode += args.join(',\n')
  pythonCode += '\n)\n\n'
  pythonCode += `print(f"Status: {response.status_code}")\n`
  pythonCode += `print(f"Response: {response.text}")`
  return pythonCode
}

export function useRequestListCopyActions(selectedItems: ComputedRef<RequestItem[]>) {
  const { t } = useI18n()
  const copyRequest = async (request: RequestItem) => {
    const full = await resolveRequestDetail(request)
    const content = JSON.stringify(full, null, 2)
    try {
      await navigator.clipboard.writeText(content)
    } catch (error) {
      console.warn('复制请求失败:', error)
    }
  }

  const copyUrl = async (request: RequestItem) => {
    const url = absoluteUrl(request)
    try {
      await navigator.clipboard.writeText(url)
    } catch (error) {
      console.warn('复制URL失败:', error)
    }
  }

  const copyCurl = async (request: RequestItem) => {
    const curl = buildCurlCommand(await resolveRequestDetail(request))
    try {
      await navigator.clipboard.writeText(curl)
    } catch (error) {
      console.warn('复制cURL失败:', error)
    }
  }

  const copyJson = async (request: RequestItem) => {
    const full = await resolveRequestDetail(request)
    const jsonData = {
      url: absoluteUrl(full),
      method: full.method,
      headers: full.headers || {},
      body: full.requestBody || null,
      timestamp: full.timestamp,
      statusCode: full.statusCode,
      responseHeaders: full.responseHeaders || {},
      responseBody: full.responseBody || null
    }

    try {
      await navigator.clipboard.writeText(JSON.stringify(jsonData, null, 2))
    } catch (error) {
      console.warn('复制JSON失败:', error)
    }
  }

  const copyPython = async (request: RequestItem) => {
    const pythonCode = buildPythonRequest(await resolveRequestDetail(request))
    try {
      await navigator.clipboard.writeText(pythonCode)
    } catch (error) {
      console.warn('复制Python代码失败:', error)
    }
  }

  const copyRawHttp = async (request: RequestItem) => {
    try {
      await copyHttpRawToClipboard(await resolveRequestDetail(request), true) // 包含请求和响应
      toast.success(t('request.toast.copyRawOk'))
    } catch (error) {
      console.error('复制HTTP原始报文失败:', error)
      toast.error(t('request.toast.copyFail', { msg: error instanceof Error ? error.message : t('request.toast.unknownError') }))
    }
  }

  const downloadRawHttp = async (request: RequestItem) => {
    try {
      const path = await downloadHttpRaw(await resolveRequestDetail(request), true) // 包含请求和响应
      if (path) toast.success(t('request.toast.downloadRawOk'))
    } catch (error) {
      console.error('下载HTTP原始报文失败:', error)
      toast.error(t('request.toast.downloadFail', { msg: error instanceof Error ? error.message : t('request.toast.unknownError') }))
    }
  }

  // 批量复制URL功能
  const batchCopyUrls = async () => {
    try {
      const urls = selectedItems.value.map(request => absoluteUrl(request))

      const urlText = urls.join('\n')
      await navigator.clipboard.writeText(urlText)
    } catch (error) {
      console.warn('批量复制URL失败:', error)
    }
  }

  // 批量复制PATH功能
  const batchCopyPaths = async () => {
    try {
      const paths = selectedItems.value.map(request => requestTarget(request))

      const pathText = paths.join('\n')
      await navigator.clipboard.writeText(pathText)
    } catch (error) {
      console.warn('批量复制路径失败:', error)
    }
  }

  return {
    copyRequest,
    copyUrl,
    copyCurl,
    copyJson,
    copyPython,
    copyRawHttp,
    downloadRawHttp,
    batchCopyUrls,
    batchCopyPaths
  }
}
