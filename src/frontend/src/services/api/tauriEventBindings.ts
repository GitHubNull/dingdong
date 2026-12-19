import { tauriApi } from './tauriApi'
import { wsTauriApi } from './wsTauriApi'
import { trafficTauriApi } from './trafficTauriApi'
import { intruderTauriApi } from './intruderTauriApi'
import { hammerTauriApi } from './hammerTauriApi'
import { networkTauriApi } from './networkTauriApi'
import { replayStreamTauriApi } from './replayStreamTauriApi'
import { authzTauriApi } from './authzTauriApi'
import { pipelineTauriApi } from './pipelineTauriApi'

type EventCallback = (data: any) => void

const EVENT_BINDERS: Record<string, (_callback: EventCallback) => void> = {
  requestCaptured: (callback) => tauriApi.onRequestCaptured(callback),
  responseCaptured: (callback) => tauriApi.onResponseCaptured(callback),
  proxyStatus: (callback) => tauriApi.onProxyStatusChanged(callback),
  interceptStatusChanged: (callback) => tauriApi.onInterceptStatusChanged(callback),
  interceptQueueUpdated: (callback) => tauriApi.onInterceptQueueUpdated(callback),
  requestUpdated: (callback) => tauriApi.onRequestUpdated(callback),
  pluginStatusChanged: (callback) => tauriApi.onPluginStatusChanged(callback),
  pluginOutput: (callback) => tauriApi.onPluginOutput(callback),
  pluginFinding: (callback) => tauriApi.onPluginFinding(callback),
  websocketSessionCaptured: (callback) => wsTauriApi.onSessionCaptured(callback),
  websocketFrameCaptured: (callback) => wsTauriApi.onFrameCaptured(callback),
  websocketSessionClosed: (callback) => wsTauriApi.onSessionClosed(callback),
  trafficEntryPromoted: (callback) => trafficTauriApi.onEntryPromoted(callback),
  intruderProgress: (callback) => intruderTauriApi.onProgress(callback),
  intruderFinished: (callback) => intruderTauriApi.onFinished(callback),
  hammerStatusChanged: (callback) => hammerTauriApi.onStatusChanged(callback),
  hammerProgress: (callback) => hammerTauriApi.onProgress(callback),
  hammerLog: (callback) => hammerTauriApi.onLog(callback),
  hammerIssue: (callback) => hammerTauriApi.onIssue(callback),
  hammerFinished: (callback) => hammerTauriApi.onFinished(callback),
  networkCredentialsRequired: (callback) => networkTauriApi.onCredentialsRequired(callback),
  networkConfigChanged: (callback) => networkTauriApi.onConfigChanged(callback),
  replayStreamChunk: (callback) => replayStreamTauriApi.onChunk(callback),
  replayStreamEnd: (callback) => replayStreamTauriApi.onEnd(callback),
  authzProgress: (callback) => authzTauriApi.onProgress(callback),
  authzFinished: (callback) => authzTauriApi.onFinished(callback),
  authzTargetsChanged: (callback) => authzTauriApi.onTargetsChanged(() => callback(null)),
  pipelineDebug: (callback) => pipelineTauriApi.onDebug(callback),
  pipelineTrace: (callback) => pipelineTauriApi.onTrace(callback)
}

export function bindTauriEvent(event: string, callback: EventCallback): void {
  const binder = EVENT_BINDERS[event]
  if (!binder) {
    console.warn(`[tauri] 未注册的事件绑定，已静默忽略: ${event}`)
    return
  }
  binder(callback)
}

/** 桌面端是否存在该事件的绑定（供桥/桌面事件映射一致性检查）。 */
export function hasTauriEventBinder(event: string): boolean {
  return event in EVENT_BINDERS
}
