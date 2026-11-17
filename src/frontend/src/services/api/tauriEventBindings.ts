import { tauriApi } from './tauriApi'
import { wsTauriApi } from './wsTauriApi'
import { trafficTauriApi } from './trafficTauriApi'
import { intruderTauriApi } from './intruderTauriApi'
import { hammerTauriApi } from './hammerTauriApi'
import { networkTauriApi } from './networkTauriApi'
import { replayStreamTauriApi } from './replayStreamTauriApi'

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
  replayStreamEnd: (callback) => replayStreamTauriApi.onEnd(callback)
}

export function bindTauriEvent(event: string, callback: EventCallback): void {
  EVENT_BINDERS[event]?.(callback)
}
