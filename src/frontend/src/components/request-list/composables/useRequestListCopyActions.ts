import type { ComputedRef } from 'vue'
import type { RequestItem } from '@/services/api'
import { copyHttpRawToClipboard, downloadHttpRaw } from '@/utils/httpRawFormatter'
import { toast } from '@/composables/useToast'
import { useI18n } from 'vue-i18n'

export function useRequestListCopyActions(selectedItems: ComputedRef<RequestItem[]>) {
  const { t } = useI18n()
  const copyRequest = async (request: RequestItem) => {
    const content = JSON.stringify(request, null, 2)
    try {
      await navigator.clipboard.writeText(content)
    } catch (error) {
      console.warn('复制请求失败:', error)
    }
  }

  const copyUrl = async (request: RequestItem) => {
    const url = `${request.host}${request.path}`
    try {
      await navigator.clipboard.writeText(url)
    } catch (error) {
      console.warn('复制URL失败:', error)
    }
  }

  const copyCurl = async (request: RequestItem) => {
    const curl = `curl -X ${request.method} "${request.host}${request.path}"`
    try {
      await navigator.clipboard.writeText(curl)
    } catch (error) {
      console.warn('复制cURL失败:', error)
    }
  }

  const copyJson = async (request: RequestItem) => {
    const jsonData = {
      url: `${request.host}${request.url}`,
      method: request.method,
      headers: request.headers || {},
      body: request.requestBody || null,
      timestamp: request.timestamp,
      statusCode: request.statusCode,
      responseHeaders: request.responseHeaders || {},
      responseBody: request.responseBody || null
    }

    try {
      await navigator.clipboard.writeText(JSON.stringify(jsonData, null, 2))
    } catch (error) {
      console.warn('复制JSON失败:', error)
    }
  }

  const copyPython = async (request: RequestItem) => {
    const url = `${request.host}${request.url}`
    const headers = request.headers || {}

    let pythonCode = `import requests\n\n`

    // 生成headers代码
    if (Object.keys(headers).length > 0) {
      pythonCode += `headers = ${JSON.stringify(headers, null, 4)}\n\n`
    }

    // 生成请求代码
    pythonCode += `response = requests.${request.method.toLowerCase()}(\n`
    pythonCode += `    url="${url}"`

    if (Object.keys(headers).length > 0) {
      pythonCode += `,\n    headers=headers`
    }

    if (request.requestBody) {
      if (request.method === 'POST' || request.method === 'PUT') {
        pythonCode += `,\n    data="""${request.requestBody}"""`
      }
    }

    pythonCode += `\n)\n\n`
    pythonCode += `print(f"Status: {response.status_code}")\n`
    pythonCode += `print(f"Response: {response.text}")`

    try {
      await navigator.clipboard.writeText(pythonCode)
    } catch (error) {
      console.warn('复制Python代码失败:', error)
    }
  }

  const copyRawHttp = async (request: RequestItem) => {
    try {
      await copyHttpRawToClipboard(request, true) // 包含请求和响应
      toast.success(t('request.toast.copyRawOk'))
    } catch (error) {
      console.error('复制HTTP原始报文失败:', error)
      toast.error(t('request.toast.copyFail', { msg: error instanceof Error ? error.message : t('request.toast.unknownError') }))
    }
  }

  const downloadRawHttp = async (request: RequestItem) => {
    try {
      const path = await downloadHttpRaw(request, true) // 包含请求和响应
      if (path) toast.success(t('request.toast.downloadRawOk'))
    } catch (error) {
      console.error('下载HTTP原始报文失败:', error)
      toast.error(t('request.toast.downloadFail', { msg: error instanceof Error ? error.message : t('request.toast.unknownError') }))
    }
  }

  // 批量复制URL功能
  const batchCopyUrls = async () => {
    try {
      const urls = selectedItems.value.map(request => {
        // 构造完整URL
        const protocol = request.isTLS ? 'https://' : 'http://'
        const host = request.host
        const path = request.url || request.path || '/'

        // 如果host已经包含协议，直接使用
        if (host.startsWith('http://') || host.startsWith('https://')) {
          return `${host}${path}`
        }

        return `${protocol}${host}${path}`
      })

      const urlText = urls.join('\n')
      await navigator.clipboard.writeText(urlText)
    } catch (error) {
      console.warn('批量复制URL失败:', error)
    }
  }

  // 批量复制PATH功能
  const batchCopyPaths = async () => {
    try {
      const paths = selectedItems.value.map(request => {
        return request.url || request.path || '/'
      })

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
