/** 调试桥事件名 → 前端 emit 名映射；桥只推送白名单内事件。 */
export const WEB_DEBUG_EVENT_MAP: Record<string, string> = {
  'request:captured': 'requestCaptured',
  'response:captured': 'responseCaptured',
  'proxy:statusChanged': 'proxyStatus',
  'intercept:statusChanged': 'interceptStatusChanged',
  'intercept:queueUpdated': 'interceptQueueUpdated',
  'request:updated': 'requestUpdated',
  'plugin:statusChanged': 'pluginStatusChanged',
  'plugin:output': 'pluginOutput',
  'plugin:finding': 'pluginFinding',
  'websocket:sessionCaptured': 'websocketSessionCaptured',
  'websocket:frameCaptured': 'websocketFrameCaptured',
  'websocket:sessionClosed': 'websocketSessionClosed',
  'traffic:entryPromoted': 'trafficEntryPromoted',
  'intruder:progress': 'intruderProgress',
  'intruder:finished': 'intruderFinished',
  'hammer:statusChanged': 'hammerStatusChanged',
  'hammer:progress': 'hammerProgress',
  'hammer:log': 'hammerLog',
  'hammer:issue': 'hammerIssue',
  'hammer:finished': 'hammerFinished'
}
