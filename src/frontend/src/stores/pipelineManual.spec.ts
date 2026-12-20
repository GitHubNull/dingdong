import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PipelineManualRunResult, RequestItem } from '@/services/api'

const mocks = vi.hoisted(() => ({ pipelineManualRun: vi.fn() }))

vi.mock('@/services/api', () => ({ apiService: mocks }))

import { manualResultKey, pipelineManual } from './pipelineManual'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeResult(
  requestId: number,
  side: 'request' | 'response',
  overrides: Partial<PipelineManualRunResult> = {}
): PipelineManualRunResult {
  return {
    requestId,
    side,
    graphId: 'g-manual',
    graphName: '手动图',
    ok: true,
    applied: true,
    error: null,
    direction: side,
    method: 'POST',
    url: 'http://a.test/api',
    statusCode: side === 'response' ? 200 : 0,
    headers: {},
    bodyBase64: '',
    durationMs: 3,
    outcomes: [],
    ...overrides
  }
}

const input = (requestId: number | string, side: 'request' | 'response' = 'request') => ({
  requestId,
  side,
  graphId: 'g-manual'
})

function requestItem(id: number | string): RequestItem {
  return { id, method: 'POST', url: 'http://a.test/api' } as RequestItem
}

describe('pipelineManual store', () => {
  beforeEach(() => {
    pipelineManual.resetForTests()
    mocks.pipelineManualRun.mockReset()
  })

  it('成功结果按 `${requestId}:${side}` 存入，string/number id 等价', async () => {
    mocks.pipelineManualRun.mockResolvedValue(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12), { graphId: 'g-manual', graphName: '手动图' })

    expect(manualResultKey(12, 'request')).toBe('12:request')
    expect(pipelineManual.getResult(12, 'request')?.result.ok).toBe(true)
    expect(pipelineManual.getResult('12', 'request')?.graphName).toBe('手动图')
    expect(pipelineManual.getResult(12, 'response')).toBeNull()
  })

  it('运行开始即清旧结果；失败或 IPC 异常后保持无结果，不残留旧值', async () => {
    mocks.pipelineManualRun.mockResolvedValueOnce(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()

    mocks.pipelineManualRun.mockResolvedValueOnce(
      makeResult(12, 'request', { ok: false, applied: false, error: '节点失败' })
    )
    const failed = await pipelineManual.runManual(input(12))
    expect(failed.ok).toBe(false)
    expect(pipelineManual.getResult(12, 'request')).toBeNull()

    mocks.pipelineManualRun.mockResolvedValueOnce(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    mocks.pipelineManualRun.mockRejectedValueOnce(new Error('boom'))
    await expect(pipelineManual.runManual(input(12))).rejects.toThrow('boom')
    expect(pipelineManual.getResult(12, 'request')).toBeNull()
  })

  it('并发同 key later-wins：旧异步返回被丢弃', async () => {
    pipelineManual.registerVisible(12)
    const first = deferred<PipelineManualRunResult>()
    const second = deferred<PipelineManualRunResult>()
    mocks.pipelineManualRun.mockReturnValueOnce(first.promise)
    mocks.pipelineManualRun.mockReturnValueOnce(second.promise)

    const p1 = pipelineManual.runManual(input(12))
    const p2 = pipelineManual.runManual(input(12))

    second.resolve(makeResult(12, 'request', { graphName: '后完成' }))
    await p2
    expect(pipelineManual.getResult(12, 'request')?.graphName).toBe('后完成')

    first.resolve(makeResult(12, 'request', { graphName: '先发起后返回' }))
    await p1
    expect(pipelineManual.getResult(12, 'request')?.graphName).toBe('后完成')
    expect(pipelineManual.pendingActivationFor(12)).toEqual({ side: 'request' })
  })

  it('无可见查看器时不写激活令牌但保留结果', async () => {
    mocks.pipelineManualRun.mockResolvedValue(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()
    expect(pipelineManual.pendingActivationFor(12)).toBeNull()
    expect(pipelineManual.consumeActivation(12)).toBeNull()
  })

  it('可见时写一次性激活令牌：消费一次即清除，结果保留', async () => {
    pipelineManual.registerVisible(12)
    mocks.pipelineManualRun.mockResolvedValue(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    expect(pipelineManual.pendingActivationFor('12')).toEqual({ side: 'request' })
    expect(pipelineManual.consumeActivation(12)).toEqual({ side: 'request' })
    expect(pipelineManual.consumeActivation(12)).toBeNull()
    expect(pipelineManual.getResult(12, 'request')).not.toBeNull()
  })

  it('可见引用计数：注销到 0 才作废未消费令牌；结果始终保留', async () => {
    pipelineManual.registerVisible(12)
    pipelineManual.registerVisible('12')
    mocks.pipelineManualRun.mockResolvedValue(makeResult(12, 'response'))
    await pipelineManual.runManual(input(12, 'response'))
    expect(pipelineManual.pendingActivationFor(12)).toEqual({ side: 'response' })

    pipelineManual.unregisterVisible(12)
    expect(pipelineManual.pendingActivationFor(12)).toEqual({ side: 'response' })
    pipelineManual.unregisterVisible(12)
    expect(pipelineManual.pendingActivationFor(12)).toBeNull()
    expect(pipelineManual.getResult(12, 'response')).not.toBeNull()
  })

  it('失败结果不写激活令牌；clearResult 清除结果与令牌', async () => {
    pipelineManual.registerVisible(12)
    mocks.pipelineManualRun.mockResolvedValueOnce(
      makeResult(12, 'request', { ok: false, error: 'bad' })
    )
    await pipelineManual.runManual(input(12))
    expect(pipelineManual.pendingActivationFor(12)).toBeNull()

    mocks.pipelineManualRun.mockResolvedValueOnce(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    expect(pipelineManual.pendingActivationFor(12)).not.toBeNull()
    pipelineManual.clearResult(12, 'request')
    expect(pipelineManual.getResult(12, 'request')).toBeNull()
    expect(pipelineManual.pendingActivationFor(12)).toBeNull()
  })

  it('resetAll 清空结果/令牌并关闭弹窗（保留可见计数）', async () => {
    pipelineManual.registerVisible(12)
    mocks.pipelineManualRun.mockResolvedValue(makeResult(12, 'request'))
    await pipelineManual.runManual(input(12))
    pipelineManual.openRunDialog(requestItem(12))
    pipelineManual.openBindingDialog({
      mode: 'new',
      sourceRequest: requestItem(12),
      result: makeResult(12, 'request')
    })

    pipelineManual.resetAll()

    expect(pipelineManual.getResult(12, 'request')).toBeNull()
    expect(pipelineManual.pendingActivationFor(12)).toBeNull()
    expect(pipelineManual.runDialog.open).toBe(false)
    expect(pipelineManual.bindingDialog.open).toBe(false)
    expect(pipelineManual.state.visible['12']).toBe(1)
  })

  it('弹窗状态：openRunDialog / closeRunDialog / openBindingDialog / closeBindingDialog', () => {
    const request = requestItem(12)
    pipelineManual.openRunDialog(request, 'response')
    expect(pipelineManual.runDialog).toMatchObject({ open: true, request, side: 'response' })
    pipelineManual.closeRunDialog()
    expect(pipelineManual.runDialog).toMatchObject({
      open: false,
      request: null,
      side: 'request'
    })

    const onPick = vi.fn()
    pipelineManual.openBindingDialog({
      mode: 'change',
      sourceRequest: request,
      result: null,
      currentEncryptGraphId: 'g-old',
      onPick
    })
    expect(pipelineManual.bindingDialog.open).toBe(true)
    expect(pipelineManual.bindingDialog.mode).toBe('change')
    pipelineManual.bindingDialog.onPick?.({ id: 'g-new' } as any)
    expect(onPick).toHaveBeenCalledWith({ id: 'g-new' })
    pipelineManual.closeBindingDialog()
    expect(pipelineManual.bindingDialog).toMatchObject({
      open: false,
      mode: 'new',
      sourceRequest: null,
      result: null,
      onPick: undefined
    })
  })
})
