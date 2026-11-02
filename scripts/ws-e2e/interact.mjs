import assert from 'node:assert/strict'

import { startProbe } from './probe.mjs'
import {
  check,
  clearHistory,
  field,
  proxiedProbeArgs,
  sessionForPath,
  setIntercept,
  sha256,
  viewFrameType,
  waitForFrame,
  waitForQueue,
  waitForQueueAbsent,
  waitForStats
} from './helpers.mjs'

export async function runInteractScenarios(ctx) {
  await textModify(ctx)
  await binaryModify(ctx)
  await dropFrame(ctx)
  await forwardFrame(ctx)
  if (!ctx.skipTimeout) await timeoutFrame(ctx)
}

async function textModify(ctx) {
  console.log('\n[1/13] 文本帧 Modify（双向拦截）')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--text', 'original-text', '--wait-ms', '45000', '--timeout-ms', '50000'
  ]))
  const view = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 'c2s' && viewFrameType(item) === 'text',
    5000,
    'c2s 文本帧'
  )
  check(ctx, 'c2s 文本帧进入拦截队列', () => {
    assert.equal(view.body, 'original-text')
    assert.equal(view.contentType, 'text/plain')
  })
  await ctx.bridge.invoke('modify_intercepted_request', {
    request_id: view.id,
    modifications: { modified_frame: { text: 'modified-text' } }
  })
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: view.id })
  const echo = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 's2c' && viewFrameType(item) === 'text',
    5000,
    's2c 回显帧'
  )
  check(ctx, 's2c 回显也进入拦截队列', () => assert.equal(echo.body, 'modified-text'))
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: echo.id })

  const { report } = await probe.done
  check(ctx, 'probe 收到改写后的文本', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'text' && frame.text === 'modified-text'))
  })
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const modified = await waitForFrame(
    ctx,
    session.id,
    (frame) => frame.direction === 'c2s' && frame.frameType === 'text' && frame.isModified
  )
  check(ctx, '数据库标记 isModified', () => assert(modified))
  const detail = await ctx.bridge.invoke('get_websocket_frame', { id: modified.id })
  check(ctx, '数据库 payload 为改写内容', () => assert.equal(detail.text, 'modified-text'))
  const stats = await waitForStats(ctx, (value) =>
    value.last_payloads?.some((payload) => payload.direction === 'c2s' && payload.preview === 'modified-text')
  )
  check(ctx, '靶站实际收到改写内容', () => {
    assert(stats.last_payloads.some((payload) => payload.direction === 'c2s' && payload.preview === 'modified-text'))
  })
}

async function binaryModify(ctx) {
  console.log('\n[2/13] 二进制帧 Modify（payloadBase64）')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--binary-hex', '010203', '--wait-ms', '45000', '--timeout-ms', '50000'
  ]))
  const view = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 'c2s' && viewFrameType(item) === 'binary',
    5000,
    'c2s 二进制帧'
  )
  check(ctx, '二进制 body 以 Base64 进入队列', () => {
    assert.equal(view.body, 'AQID')
    assert.equal(view.contentType, 'application/octet-stream')
  })
  await ctx.bridge.invoke('modify_intercepted_request', {
    request_id: view.id,
    modifications: { modified_frame: { payloadBase64: 'CQgH' } }
  })
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: view.id })
  const echo = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 's2c' && viewFrameType(item) === 'binary',
    5000,
    's2c 二进制回显'
  )
  check(ctx, 's2c 回显为改写后的字节', () => assert.equal(echo.body, 'CQgH'))
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: echo.id })

  const expected = sha256(Buffer.from([9, 8, 7]))
  const { report } = await probe.done
  check(ctx, 'probe 收到改写后的二进制', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'binary' && frame.sha256 === expected))
  })
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const modified = await waitForFrame(
    ctx,
    session.id,
    (frame) => frame.direction === 'c2s' && frame.frameType === 'binary' && frame.isModified
  )
  const detail = await ctx.bridge.invoke('get_websocket_frame', { id: modified.id })
  check(ctx, '数据库二进制 payload 为改写字节', () => {
    assert.equal(field(detail, 'payloadBase64', 'payload_base64'), 'CQgH')
  })
}

async function dropFrame(ctx) {
  console.log('\n[3/13] Drop 数据帧')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--text', 'drop-me', '--wait-ms', '1500', '--timeout-ms', '6000'
  ]))
  const view = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 'c2s' && item.body === 'drop-me',
    5000,
    '待 Drop 帧'
  )
  await ctx.bridge.invoke('drop_intercepted_request', { request_id: view.id })
  const { report } = await probe.done
  check(ctx, '服务端未收到被 Drop 的帧', () => {
    assert(!report.received.some((frame) => (frame.text || frame.preview || '').includes('drop-me')))
  })
  check(ctx, 'probe 在 Drop 后超时退出', () => assert.equal(report.timedOut, true))
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const dropped = await waitForFrame(
    ctx,
    session.id,
    (frame) => frame.direction === 'c2s' && frame.isDropped
  )
  check(ctx, '数据库标记 isDropped', () => {
    assert(dropped.isIntercepted)
    assert(!dropped.isModified)
  })
  const stats = await ctx.targetStats()
  check(ctx, '靶站统计中不含 drop-me', () => {
    assert(!(stats.last_payloads || []).some((payload) => (payload.preview || '').includes('drop-me')))
  })
}

async function forwardFrame(ctx) {
  console.log('\n[4/13] Forward 原样放行')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(proxiedProbeArgs(ctx, '/api/ws/echo', [
    '--text', 'forward-me', '--wait-ms', '45000', '--timeout-ms', '50000'
  ]))
  const view = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 'c2s' && item.body === 'forward-me',
    5000,
    '待 Forward 帧'
  )
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: view.id })
  const echo = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 's2c' && item.body === 'forward-me',
    5000,
    'Forward 后回显'
  )
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: echo.id })
  const { report } = await probe.done
  check(ctx, 'probe 收到原样回显', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'text' && frame.text === 'forward-me'))
  })
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const frame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 'c2s' && item.isIntercepted
  )
  check(ctx, '仅标记 isIntercepted，未修改未丢弃', () => {
    assert(!frame.isModified)
    assert(!frame.isDropped)
  })
}

async function timeoutFrame(ctx) {
  console.log('\n[5/13] 30s 超时自动放行（约 31s）')
  await clearHistory(ctx)
  await ctx.resetTargetStats()
  await setIntercept(ctx, true)
  const probe = startProbe(
    proxiedProbeArgs(ctx, '/api/ws/echo', [
      '--text', 'timeout-me', '--wait-ms', '50000', '--timeout-ms', '55000'
    ]),
    { killAfterMs: 65000 }
  )
  const view = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 'c2s' && item.body === 'timeout-me',
    5000,
    '超时场景帧'
  )
  const started = Date.now()
  await waitForQueueAbsent(ctx, view.id, 35000)
  const elapsed = Date.now() - started
  check(ctx, `约 30s 后自动放行（实测 ${(elapsed / 1000).toFixed(1)}s）`, () => {
    assert(elapsed >= 28000 && elapsed <= 38000)
  })
  const echo = await waitForQueue(
    ctx,
    (item) => item.kind === 'websocket' && item.direction === 's2c' && item.body === 'timeout-me',
    5000,
    '超时后的 s2c 回显'
  )
  await ctx.bridge.invoke('forward_intercepted_request', { request_id: echo.id })
  const { report } = await probe.done
  check(ctx, '超时后原帧到达靶站并回显', () => {
    assert.equal(report.error, null)
    assert(report.received.some((frame) => frame.type === 'text' && frame.text === 'timeout-me'))
  })
  const session = await sessionForPath(ctx, '/api/ws/echo')
  const frame = await waitForFrame(
    ctx,
    session.id,
    (item) => item.direction === 'c2s' && item.isIntercepted
  )
  check(ctx, '数据库仅标记 isIntercepted', () => {
    assert(!frame.isModified)
    assert(!frame.isDropped)
  })
}
