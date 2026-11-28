import { apiService } from './api'
import type { PluginUiBundle } from './api/pluginTypes'
import { comparerStore } from '@/stores/comparer'

export const BRIDGE_CLIENT = String.raw`(function () {
  var token = null
  var seq = 0
  var pending = new Map()
  function send(message) { parent.postMessage(message, '*') }
  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || typeof data !== 'object') return
    if (data.type === 'dingdong-plugin:handshake') {
      token = data.token
      window.dingdong.__dialog = data.dialog || null
      window.dingdong.__ready = true
      window.dispatchEvent(new Event('dingdong-ready'))
      return
    }
    if (data.type === 'dingdong-plugin:response') {
      var entry = pending.get(data.id)
      if (!entry) return
      pending.delete(data.id)
      if (data.ok) entry.resolve(data.value)
      else entry.reject(new Error(data.error || 'plugin bridge call failed'))
    }
  })
  function request(method, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq
      pending.set(id, { resolve: resolve, reject: reject })
      send({ type: 'dingdong-plugin:request', token: token, id: id, method: method, payload: payload })
    })
  }
  window.dingdong = {
    getConfig: function () { return request('getConfig') },
    setConfig: function (patch) { return request('setConfig', patch) },
    call: function (action, payload) { return request('call', { action: action, payload: payload }) },
    log: function (message) { return request('log', { message: String(message) }) },
    copyText: function (text) { return request('copyText', { text: String(text) }) },
    saveFile: function (name, content) { return request('saveFile', { name: String(name), content: String(content) }) },
    pickDirectory: function () { return request('pickDirectory') },
    pickFile: function () { return request('pickFile') },
    getDialogContext: function () { return window.dingdong.__dialog },
    closeDialog: function () { return request('closeDialog') },
    sendToComparer: function (text, label) { return request('sendToComparer', { text: String(text), label: label == null ? undefined : String(label) }) }
  }
  send({ type: 'dingdong-plugin:hello' })
})()`

export function buildPluginSrcdoc(bundle: PluginUiBundle): string {
  const html = bundle.html ?? ''
  if (!html) return ''
  const bridge = `<script>${BRIDGE_CLIENT}</script>`
  const style = bundle.css ? `<style>${bundle.css}</style>` : ''
  const script = bundle.js ? `<script>${bundle.js}</script>` : ''
  if (html.includes('</head>')) {
    return html.replace('</head>', `${style}${bridge}</head>`).replace('</body>', `${script}</body>`)
  }
  return `${style}${bridge}${html}${script}`
}

/** 插件弹窗上下文：宿主经 handshake 下发给 dialog 模式下的插件 UI。 */
export interface PluginDialogContext {
  pluginId: string
  actionId: string
  requestIds: number[]
}

export function attachPluginBridge(
  iframe: HTMLIFrameElement,
  pluginId: string,
  onLog: (message: string) => void,
  dialogContext?: PluginDialogContext | null,
  onCloseDialog?: () => void
): () => void {
  const token = crypto.randomUUID()
  const listener = (event: MessageEvent) => {
    if (event.source !== iframe.contentWindow) return
    const data = event.data
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return
    if (!data.type.startsWith('dingdong-plugin:')) return
    const target = iframe.contentWindow
    if (!target) return
    if (data.type === 'dingdong-plugin:hello') {
      target.postMessage(
        { type: 'dingdong-plugin:handshake', token, dialog: dialogContext ?? null },
        '*'
      )
      return
    }
    if (data.type !== 'dingdong-plugin:request' || data.token !== token) return
    void routeRequest(target, pluginId, data, onLog, onCloseDialog)
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}

async function routeRequest(
  target: Window,
  pluginId: string,
  data: { id: number; method: string; payload?: any },
  onLog: (message: string) => void,
  onCloseDialog?: () => void
): Promise<void> {
  let ok = true
  let value: unknown = null
  let error = ''
  try {
    switch (data.method) {
      case 'getConfig':
        value = await apiService.getPluginConfig(pluginId)
        break
      case 'setConfig':
        value = await apiService.setPluginConfig(pluginId, data.payload ?? {})
        break
      case 'call':
        value = await apiService.callPluginAction(
          pluginId,
          String(data.payload?.action ?? ''),
          data.payload?.payload
        )
        break
      case 'log': {
        const message = String(data.payload?.message ?? '')
        onLog(message)
        // 浏览器调试桥未桥接该写命令，失败不影响插件页
        await apiService.logPluginUiMessage?.(pluginId, message).catch(() => {})
        break
      }
      case 'copyText': {
        value = { copied: await copyTextToClipboard(String(data.payload?.text ?? '')) }
        break
      }
      case 'saveFile': {
        value = await savePluginFile(
          String(data.payload?.name ?? 'plugin-export.txt'),
          String(data.payload?.content ?? '')
        )
        break
      }
      case 'pickDirectory': {
        if (!apiService.pickDirectory) throw new Error('当前环境不支持目录选择')
        value = await apiService.pickDirectory()
        break
      }
      case 'pickFile': {
        if (!apiService.openFileDialog) throw new Error('当前环境不支持文件选择')
        value = await apiService.openFileDialog()
        break
      }
      case 'closeDialog': {
        onCloseDialog?.()
        value = { closed: true }
        break
      }
      case 'sendToComparer': {
        comparerStore.sendToComparer(String(data.payload?.text ?? ''), {
          label: data.payload?.label == null ? undefined : String(data.payload.label)
        })
        value = { sent: true }
        break
      }
      default:
        throw new Error(`unsupported bridge method: ${data.method}`)
    }
  } catch (caught) {
    ok = false
    error = caught instanceof Error ? caught.message : String(caught)
  }
  target.postMessage({ type: 'dingdong-plugin:response', id: data.id, ok, value, error }, '*')
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

async function savePluginFile(
  name: string,
  content: string
): Promise<{ saved: boolean; path?: string }> {
  try {
    const bytes = new TextEncoder().encode(content)
    const path = await apiService.saveBinaryFile(bytes, { defaultPath: name })
    if (path) return { saved: true, path }
  } catch {
    // browser debug bridge does not implement the write path
  }
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
  return { saved: true }
}
