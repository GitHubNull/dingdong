import assert from 'node:assert/strict'

import { startProbe } from './probe.mjs'
import {
  check,
  clearHistory,
  directProbeArgs,
  framesFor,
  proxiedProbeArgs,
  sessionForPath,
  setIntercept,
  viewFrameType,
  waitForFrame,
  waitForSession,
  waitForStats
} from './helpers.mjs'

export async function runProtocolScenarios(ctx) {
  await largeTruncation(ctx)
  await largeBypassIntercept(ctx)
  await closeCode(ctx)
  await extensionStripping(ctx)
  await controlFrames(ctx)
  await livePush(ctx)
  await supportChat(ctx)
  await concurrentAndClear(ctx)
}

async function largeTruncation(ctx) {
  console.log('\n[6/13] 1.5 MiB 大帧截断入库')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, false)
  const size = 1572864
  const probe = startProbe(proxiedProbeArgs(ctx, `/api/ws/large?bytes=${size}&kind=text&hold_ms=4000&marker=true`, [
    '--collect', '2', '--wait-ms', '20000', '--timeout-ms', '25000'
  ]))
  const { report } = await probe.done
  check(ctx, 'probe 收到 1.5 MiB 文本', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'text' && frame.size === size))
  })
  const session = await sessionForPath(ctx, '/api/ws/large')
  const frame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 's2c' && viewFrameType(item) === 'text' && item.size === size
  )
  check(ctx, '数据库截断标记与原始长度正确', () => {
    assert.equal(frame.truncated, true)
    assert.equal(frame.size, size)
  })
  const stats = await ctx.targetStats()
  check(ctx, '靶站实际发送了大帧', () => {
    assert((stats.last_payloads || []).some(
      (payload) => payload.direction === 's2c' && payload.frame_type === 'text' && payload.size === size
    ))
  })
}

async function largeBypassIntercept(ctx) {
  console.log('\n[7/13] 9 MiB 大帧不进入拦截队列')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const size = 9 * 1024 * 1024
  const probe = startProbe(proxiedProbeArgs(ctx, `/api/ws/large?bytes=${size}&kind=binary&hold_ms=4000&marker=false`, [
    '--collect', '1', '--wait-ms', '30000', '--timeout-ms', '35000'
  ]))
  const { report } = await probe.done
  check(ctx, 'probe 收到 9 MiB 二进制', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'binary' && frame.size === size))
  })
  const queue = await ctx.bridge.invoke('get_intercept_queue')
  check(ctx, '9 MiB 帧未进入拦截队列', () => assert.equal(queue.length, 0))
  const session = await sessionForPath(ctx, '/api/ws/large')
  const frame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 's2c' && viewFrameType(item) === 'binary' && item.size === size
  )
  check(ctx, '数据库标记截断且未拦截', () => {
    assert.equal(frame.truncated, true)
    assert.equal(frame.isIntercepted, false)
  })
}

async function closeCode(ctx) {
  console.log('\n[8/13] 指定关闭码 4001')
  await clearHistory(ctx)
  await setIntercept(ctx, false)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/close?code=4001&reason=done&delay_ms=100', [
    '--wait-ms', '5000', '--timeout-ms', '8000'
  ]))
  const { report } = await probe.done
  check(ctx, 'probe 收到 Close 4001', () => {
    assert.equal(report.error, null)
    assert.equal(report.closed?.code, 4001)
    assert.equal(report.closed?.reason, 'done')
  })
  const session = await waitForSession(
    ctx,
    (item) => item.url.includes('/api/ws/close') && item.status === 'closed'
  )
  check(ctx, '会话入库 closeCode/closeReason/endedAt', () => {
    assert.equal(session.closeCode, 4001)
    assert.equal(session.closeReason, 'done')
    assert(session.endedAt)
  })
}

async function extensionStripping(ctx) {
  console.log('\n[9/13] permessage-deflate 扩展头剥离')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, false)
  const direct = await startProbe(directProbeArgs(ctx, '/api/ws/echo', [
    '--offer-extensions', 'permessage-deflate', '--text', 'ext-direct',
    '--collect', '1', '--wait-ms', '5000', '--timeout-ms', '8000'
  ])).done
  check(ctx, '直连时靶站收到扩展头', () => assert.equal(direct.report.error, null))
  const directStats = await waitForStats(ctx, (stats) =>
    (stats.handshakes || []).some((item) => item.sec_websocket_extensions === 'permessage-deflate')
  )
  check(ctx, '直连握手记录 permessage-deflate', () => {
    assert.equal(directStats.handshakes.at(-1).sec_websocket_extensions, 'permessage-deflate')
  })

  await clearHistory(ctx)
  await ctx.resetTargetStats()
  const proxied = await startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--offer-extensions', 'permessage-deflate', '--text', 'ext-proxied',
    '--collect', '1', '--wait-ms', '5000', '--timeout-ms', '8000'
  ])).done
  check(ctx, '经代理连接仍成功', () => {
    assert.equal(proxied.report.error, null)
    assert(proxied.report.received.some((frame) => frame.type === 'text' && frame.text === 'ext-proxied'))
  })
  const proxiedStats = await waitForStats(ctx, (stats) => (stats.handshakes || []).length > 0)
  check(ctx, '经代理后靶站不再收到扩展头', () => {
    assert.equal(proxiedStats.handshakes.at(-1).sec_websocket_extensions, null)
  })
}

async function controlFrames(ctx) {
  console.log('\n[10/13] Ping/Pong 控制帧直通')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--ping', 'hb', '--wait-ms', '2500', '--timeout-ms', '5000'
  ]))
  const { report } = await probe.done
  check(ctx, 'probe 收到 Pong', () => {
    assert.equal(report.error, null)
    assert(report.pongs >= 1)
  })
  const queue = await ctx.bridge.invoke('get_intercept_queue')
  check(ctx, '控制帧不进入拦截队列', () => assert.equal(queue.length, 0))
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const pingFrame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 'c2s' && viewFrameType(item) === 'ping'
  )
  const pongFrame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 's2c' && viewFrameType(item) === 'pong'
  )
  check(ctx, '数据库包含 ping/pong 记录', () => {
    assert(pingFrame)
    assert(pongFrame)
  })
}

async function livePush(ctx) {
  console.log('\n[11/13] 实时推送与心跳')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, false)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/live?interval_ms=500&topics=orders,inventory,media', [
    '--collect', '5', '--wait-ms', '8000', '--timeout-ms', '10000'
  ]))
  const { report } = await probe.done
  check(ctx, '收到 welcome/order/media', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'text' && (frame.text || '').includes('welcome')))
    assert(report.received.some((frame) => frame.type === 'text' && (frame.text || '').includes('order.created')))
    assert(report.received.some((frame) => frame.type === 'binary' && frame.size === 4096))
  })
  check(ctx, '收到服务端心跳 Ping', () => assert(report.pings >= 1))
  const session = await sessionForPath(ctx, '/api/ws/live')
  const frames = await framesFor(ctx, session.id)
  check(ctx, '数据库包含文本/二进制/ping 帧', () => {
    assert(frames.some((frame) => frame.frameType === 'text' && frame.direction === 's2c'))
    assert(frames.some((frame) => frame.frameType === 'binary' && frame.direction === 's2c'))
    assert(frames.some((frame) => frame.frameType === 'ping' && frame.direction === 's2c'))
  })
}

async function supportChat(ctx) {
  console.log('\n[12/13] 客服聊天')
  await clearHistory(ctx)
  await setIntercept(ctx, false)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/support', [
    '--text', '{"type":"message","text":"你好，什么时候发货？"}',
    '--collect', '1', '--wait-ms', '5000', '--timeout-ms', '8000'
  ]))
  const { report } = await probe.done
  check(ctx, '收到客服回复', () => {
    assert.equal(report.error, null)
    const reply = report.received.find((frame) => frame.type === 'text')
    assert(reply)
    assert(reply.text.includes('[客服]'))
    assert(reply.text.includes('你好'))
  })
}

async function concurrentAndClear(ctx) {
  console.log('\n[13/13] 并发会话与清空历史')
  await clearHistory(ctx)
  await setIntercept(ctx, false)
  const first = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--text', 'first', '--wait-ms', '5000', '--timeout-ms', '8000'
  ]))
  const second = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--text', 'second', '--wait-ms', '5000', '--timeout-ms', '8000'
  ]))
  const results = await Promise.all([first.done, second.done])
  check(ctx, '两个并发会话都收到回显', () => {
    assert.equal(results[0].report.error, null)
    assert.equal(results[1].report.error, null)
    assert(results[0].report.received.some((frame) => frame.text === 'first'))
    assert(results[1].report.received.some((frame) => frame.text === 'second'))
  })
  const sessions = await ctx.bridge.invoke('get_websocket_sessions', { limit: 20, offset: 0 })
  check(ctx, '数据库记录至少两个会话', () => assert(sessions.length >= 2))
  await clearHistory(ctx)
  const after = await ctx.bridge.invoke('get_websocket_sessions', { limit: 20, offset: 0 })
  const stats = await ctx.bridge.invoke('get_websocket_stats')
  check(ctx, '清空后会话与帧归零', () => {
    assert.equal(after.length, 0)
    assert.equal(stats.totalSessions, 0)
    assert.equal(stats.totalFrames, 0)
  })
}
