import { apiService } from './api'
import type { PluginUiBundle } from './api/pluginTypes'

const BRIDGE_CLIENT = String.raw`(function () {
  var token = null
  var seq = 0
  var pending = new Map()
  function send(message) { parent.postMessage(message, '*') }
  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || typeof data !== 'object') return
    if (data.type === 'dingdong-plugin:handshake') {
      token = data.token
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
    log: function (message) { return request('log', { message: String(message) }) }
  }
  send({ type: 'dingdong-plugin:hello' })
})()`

export function buildPluginSrcdoc(bundle: PluginUiBundle): string {
  const bridge = `<script>${BRIDGE_CLIENT}</script>`
  const style = bundle.css ? `<style>${bundle.css}</style>` : ''
  const script = bundle.js ? `<script>${bundle.js}</script>` : ''
  const html = bundle.html
  if (html.includes('</head>')) {
    return html.replace('</head>', `${style}${bridge}</head>`).replace('</body>', `${script}</body>`)
  }
  return `${style}${bridge}${html}${script}`
}

export function attachPluginBridge(
  iframe: HTMLIFrameElement,
  pluginId: string,
  onLog: (message: string) => void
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
      target.postMessage({ type: 'dingdong-plugin:handshake', token }, '*')
      return
    }
    if (data.type !== 'dingdong-plugin:request' || data.token !== token) return
    void routeRequest(target, pluginId, data, onLog)
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}

async function routeRequest(
  target: Window,
  pluginId: string,
  data: { id: number; method: string; payload?: any },
  onLog: (message: string) => void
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
      default:
        throw new Error(`unsupported bridge method: ${data.method}`)
    }
  } catch (caught) {
    ok = false
    error = caught instanceof Error ? caught.message : String(caught)
  }
  target.postMessage({ type: 'dingdong-plugin:response', id: data.id, ok, value, error }, '*')
}
