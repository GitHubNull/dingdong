import crypto from 'node:crypto'

import { sleep } from '../bench/util.mjs'

export async function setIntercept(ctx, enabled) {
  await ctx.bridge.invoke(enabled ? 'enable_intercept' : 'disable_intercept')
}

export async function clearHistory(ctx) {
  await ctx.bridge.invoke('clear_websocket_history')
}

export async function waitForQueue(ctx, predicate, timeoutMs = 5000, label = '拦截队列') {
  const deadline = Date.now() + timeoutMs
  let queue = []
  while (Date.now() < deadline) {
    queue = await ctx.bridge.invoke('get_intercept_queue')
    const view = queue.find(predicate)
    if (view) return view
    await sleep(50)
  }
  const summary = queue.map((view) => ({
    id: view.id,
    kind: view.kind,
    direction: view.direction,
    frameType: viewFrameType(view),
    bodyLength: view.body?.length ?? 0
  }))
  throw new Error(`等待 ${label} 超时；当前队列：${JSON.stringify(summary)}`)
}

export async function waitForQueueAbsent(ctx, id, timeoutMs = 35000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const queue = await ctx.bridge.invoke('get_intercept_queue')
    if (!queue.some((view) => view.id === id)) return
    await sleep(100)
  }
  throw new Error(`拦截项 ${id} 在 ${timeoutMs}ms 内未自动放行`)
}

export async function waitForNoQueue(ctx, predicate, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const queue = await ctx.bridge.invoke('get_intercept_queue')
    if (queue.some(predicate)) return false
    await sleep(50)
  }
  return true
}

export async function waitForSession(ctx, predicate, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs
  let sessions = []
  while (Date.now() < deadline) {
    sessions = await ctx.bridge.invoke('get_websocket_sessions', { limit: 20, offset: 0 })
    const session = sessions.find(predicate)
    if (session) return session
    await sleep(50)
  }
  throw new Error(`等待会话超时；当前会话：${JSON.stringify(sessions.map((s) => s.url))}`)
}

export async function sessionForPath(ctx, pathFragment) {
  const sessions = await ctx.bridge.invoke('get_websocket_sessions', { limit: 20, offset: 0 })
  return sessions.find((session) => session.url.includes(pathFragment)) ?? sessions[0]
}

export async function framesFor(ctx, sessionId) {
  return ctx.bridge.invoke('get_websocket_frames', {
    session_id: sessionId,
    limit: 200,
    offset: 0
  })
}

export async function frameDetail(ctx, id) {
  return ctx.bridge.invoke('get_websocket_frame', { id })
}

export async function waitForFrame(ctx, sessionId, predicate, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const frames = await framesFor(ctx, sessionId)
    const frame = frames.find(predicate)
    if (frame) return frame
    await sleep(50)
  }
  throw new Error(`等待帧状态超时（session=${sessionId}）`)
}

export async function waitForStats(ctx, predicate, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs
  let stats = null
  while (Date.now() < deadline) {
    stats = await ctx.targetStats()
    if (predicate(stats)) return stats
    await sleep(100)
  }
  return stats
}

export function check(ctx, name, assertion) {
  try {
    assertion()
    ctx.checks.push({ name, ok: true })
    console.log(`  ✓ ${name}`)
  } catch (error) {
    ctx.checks.push({ name, ok: false, error: error.message })
    console.error(`  ✗ ${name}: ${error.message}`)
    throw error
  }
}

export function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

export function field(object, camel, snake) {
  return object?.[camel] ?? object?.[snake]
}

export function viewFrameType(view) {
  return field(view, 'frameType', 'frame_type')
}

export function proxiedProbeArgs(ctx, wsPath, extra = []) {
  return [
    '--url', `wss://127.0.0.1:${ctx.shopPort}${wsPath}`,
    '--proxy', `127.0.0.1:${ctx.proxyPort}`,
    '--ca', ctx.dingdongCaPath,
    ...extra
  ]
}

export function directProbeArgs(ctx, wsPath, extra = []) {
  return [
    '--url', `wss://127.0.0.1:${ctx.shopPort}${wsPath}`,
    '--ca', ctx.shopCaPath,
    ...extra
  ]
}
