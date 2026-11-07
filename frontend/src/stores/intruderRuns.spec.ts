import { beforeEach, describe, expect, it } from 'vitest'

import type { IntruderResultRow } from '@/services/api'
import type { RegisterRunInput } from './intruderRunModel'
import { intruderRunsStore } from './intruderRuns'

function row(index: number, extra: Partial<IntruderResultRow> = {}): IntruderResultRow {
  return {
    index,
    payloads: [`p${index}`],
    statusCode: 200,
    length: 10,
    durationMs: 5,
    matches: [],
    extracts: [],
    responseHeaders: {},
    responseBodyBase64: '',
    ...extra
  }
}

function register(
  attackId: string,
  targetId = 't1',
  extra: Partial<RegisterRunInput> = {}
): void {
  intruderRunsStore.registerRun({
    attackId,
    targetId,
    targetTitle: 'GET https://x.test/',
    templateText: 'GET https://x.test/?a=§1§\n\n',
    attackType: 'sniper',
    positionCount: 1,
    payloadSummaries: ['Simple list × 1'],
    matchNames: [],
    extractNames: [],
    showPayloadHits: false,
    total: 10,
    storeRequests: true,
    storeResponses: true,
    baseline: true,
    baseRequest: { method: 'GET', url: 'https://x.test/', headers: {}, body: '' },
    ...extra
  })
}

describe('intruderRunsStore', () => {
  beforeEach(() => {
    intruderRunsStore.clearAll()
  })

  it('每目标 runNo 递增且删除后不回收；runsForTarget 最新在前', () => {
    register('a1', 't1')
    register('a2', 't1')
    register('b1', 't2')
    const t1 = intruderRunsStore.runsForTarget('t1')
    expect(t1.map((run) => run.runNo)).toEqual([2, 1])
    expect(intruderRunsStore.runsForTarget('t2')[0].runNo).toBe(1)
    intruderRunsStore.removeRun('a2')
    register('a3', 't1')
    expect(intruderRunsStore.findRun('a3')?.runNo).toBe(3)
  })

  it('追加行归属 run，选中 run 后自动选中最新的报文', () => {
    register('a1')
    intruderRunsStore.selectRun('a1')
    intruderRunsStore.appendRows('a1', [row(0), row(1)])
    expect(intruderRunsStore.rows.value).toHaveLength(2)
    expect(intruderRunsStore.runs.value[0].rowCount).toBe(2)
    expect(intruderRunsStore.runIndices('a1')).toEqual([0, 1])
    expect(intruderRunsStore.selectedRow.value?.index).toBe(1)
    expect(intruderRunsStore.absoluteBase.value).toBe(0)
  })

  it('未知 attackId 的行被丢弃', () => {
    intruderRunsStore.appendRows('nope', [row(0)])
    expect(intruderRunsStore.rows.value).toHaveLength(0)
  })

  it('超过 5000 行时从头部裁剪并记录 trimmedCount', () => {
    register('a1')
    const rows = Array.from({ length: 5001 }, (_, index) => row(index))
    intruderRunsStore.appendRows('a1', rows)
    expect(intruderRunsStore.rows.value).toHaveLength(5000)
    expect(intruderRunsStore.absoluteBase.value).toBe(1)
    expect(intruderRunsStore.rows.value[0].index).toBe(1)
    const run = intruderRunsStore.runs.value[0]
    expect(run.rowCount).toBe(5000)
    expect(run.trimmedCount).toBe(1)
    expect(run.startAbs).toBe(1)
  })

  it('字符预算超限时裁剪旧行但保留最新一行', () => {
    register('a1')
    const big = 'a'.repeat(17 * 1024 * 1024)
    intruderRunsStore.appendRows('a1', [
      row(0, { requestBase64: big }),
      row(1, { requestBase64: big })
    ])
    expect(intruderRunsStore.rows.value).toHaveLength(1)
    expect(intruderRunsStore.rows.value[0].index).toBe(1)
    expect(intruderRunsStore.runs.value[0].trimmedCount).toBe(1)
  })

  it('选中行被裁掉时清空选中', () => {
    register('a1')
    intruderRunsStore.appendRows('a1', [row(0), row(1)])
    intruderRunsStore.selectAbs(0)
    const rows = Array.from({ length: 5000 }, (_, index) => row(index + 2))
    intruderRunsStore.appendRows('a1', rows)
    expect(intruderRunsStore.selectedAbs.value).toBeNull()
    expect(intruderRunsStore.selectedRow.value).toBeNull()
  })

  it('selectLatestInRun 定位最后一条报文', () => {
    register('a1')
    intruderRunsStore.appendRows('a1', [row(0), row(1), row(2)])
    intruderRunsStore.selectLatestInRun('a1')
    expect(intruderRunsStore.selectedRow.value?.index).toBe(2)
  })

  it('进度与结束状态写回 run', () => {
    register('a1')
    intruderRunsStore.appendRows('a1', [row(0)])
    intruderRunsStore.updateProgress('a1', 5, 10)
    intruderRunsStore.finishRun('a1', 'stopped', 10, 2)
    const run = intruderRunsStore.runs.value[0]
    expect(run.done).toBe(5)
    expect(run.status).toBe('stopped')
    expect(run.errorCount).toBe(2)
    expect(run.finishedAt).toBeTypeOf('number')
  })

  it('removeRun 删除 run 与其报文并重算区间；运行中拒绝', () => {
    register('a1')
    intruderRunsStore.appendRows('a1', [row(0), row(1)])
    register('a2')
    intruderRunsStore.appendRows('a2', [row(0)])
    expect(intruderRunsStore.removeRun('a1')).toBe(false)
    intruderRunsStore.finishRun('a1', 'completed', 2, 0)
    expect(intruderRunsStore.removeRun('a1')).toBe(true)
    expect(intruderRunsStore.rows.value).toHaveLength(1)
    expect(intruderRunsStore.runs.value.map((run) => run.attackId)).toEqual(['a2'])
    expect(intruderRunsStore.runs.value[0].startAbs).toBe(0)
    expect(intruderRunsStore.runs.value[0].rowCount).toBe(1)
    expect(intruderRunsStore.selectedRunId.value).toBeNull()
  })

  it('discardRun 可强制移除运行中的 run（启动失败回滚）', () => {
    register('a1')
    intruderRunsStore.discardRun('a1')
    expect(intruderRunsStore.runs.value).toHaveLength(0)
  })

  it('clearRunsForTarget 仅清目标记录；运行中目标拒绝', () => {
    register('a1', 't1')
    intruderRunsStore.appendRows('a1', [row(0)])
    register('b1', 't2')
    expect(intruderRunsStore.clearRunsForTarget('t1')).toBe(false)
    intruderRunsStore.finishRun('a1', 'completed', 1, 0)
    expect(intruderRunsStore.clearRunsForTarget('t1')).toBe(true)
    expect(intruderRunsStore.runsForTarget('t1')).toHaveLength(0)
    expect(intruderRunsStore.runsForTarget('t2')).toHaveLength(1)
    expect(intruderRunsStore.rows.value).toHaveLength(0)
  })

  it('clearAll 清空 run/rows/选中', () => {
    register('a1')
    intruderRunsStore.appendRows('a1', [row(0)])
    intruderRunsStore.selectRun('a1')
    intruderRunsStore.clearAll()
    expect(intruderRunsStore.runs.value).toHaveLength(0)
    expect(intruderRunsStore.rows.value).toHaveLength(0)
    expect(intruderRunsStore.selectedRunId.value).toBeNull()
    expect(intruderRunsStore.selectedAbs.value).toBeNull()
  })
})
