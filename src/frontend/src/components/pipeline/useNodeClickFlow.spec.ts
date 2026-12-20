import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NODE_CLICK_FLOW_MS, useNodeClickFlow } from './useNodeClickFlow'

describe('useNodeClickFlow', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    useNodeClickFlow().clear()
    vi.useRealTimers()
  })

  it('点击节点时其入边与出边均进入流动，其他边不受影响', () => {
    const flow = useNodeClickFlow()
    flow.trigger(['n2'])
    expect(flow.isFlowing('n1', 'n2')).toBe(true)
    expect(flow.isFlowing('n2', 'n3')).toBe(true)
    expect(flow.isFlowing('n1', 'n3')).toBe(false)
  })

  it('约 3 秒后自动停止', () => {
    const flow = useNodeClickFlow()
    flow.trigger(['n2'])
    vi.advanceTimersByTime(NODE_CLICK_FLOW_MS - 1)
    expect(flow.isFlowing('n1', 'n2')).toBe(true)
    vi.advanceTimersByTime(1)
    expect(flow.isFlowing('n1', 'n2')).toBe(false)
  })

  it('重复点击同一节点会重新计时并推进序列', () => {
    const flow = useNodeClickFlow()
    flow.trigger(['n2'])
    const firstSeq = flow.seqFor('n1', 'n2')
    vi.advanceTimersByTime(2000)
    flow.trigger(['n2'])
    const secondSeq = flow.seqFor('n1', 'n2')
    expect(secondSeq).toBeGreaterThan(firstSeq)
    vi.advanceTimersByTime(2000)
    expect(flow.isFlowing('n1', 'n2')).toBe(true)
    vi.advanceTimersByTime(1000)
    expect(flow.isFlowing('n1', 'n2')).toBe(false)
  })

  it('clear 立即清除全部节点流动与计时器', () => {
    const flow = useNodeClickFlow()
    flow.trigger(['n1', 'n2'])
    flow.clear()
    expect(flow.isFlowing('n1', 'n2')).toBe(false)
    expect(flow.isFlowing('n2', 'n3')).toBe(false)
  })
})
