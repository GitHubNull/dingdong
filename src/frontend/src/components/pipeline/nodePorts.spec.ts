import { describe, expect, it } from 'vitest'

import { handleIdToPort, nodeOutputPorts, portToHandleId } from './nodePorts'

describe('nodePorts', () => {
  it('旧单端口节点只有端口 0 且无名 Handle', () => {
    for (const kind of ['encode', 'decode', 'change', 'delay'] as const) {
      const ports = nodeOutputPorts(kind, {})
      expect(ports).toEqual([{ port: 0, label: '' }])
    }
  })

  it('switch 按规则数动态扩展并追加 otherwise 端口', () => {
    const ports = nodeOutputPorts('switch', {
      rules: [{}, {}, {}],
      otherwise: true
    })
    expect(ports.map((port) => port.port)).toEqual([0, 1, 2, 3])
    expect(ports[3].label).toBe('otherwise')
    expect(ports[3].handleId).toBe('p-3')
    // 无 otherwise 时最后一个规则是末端口
    const noOtherwise = nodeOutputPorts('switch', { rules: [{}] })
    expect(noOtherwise.map((port) => port.port)).toEqual([0])
  })

  it('function 固定 8 个端口', () => {
    const ports = nodeOutputPorts('function', {})
    expect(ports).toHaveLength(8)
    expect(ports[7].handleId).toBe('p-7')
  })

  it('双端口节点标签', () => {
    expect(nodeOutputPorts('filter', {}).map((p) => p.label)).toEqual(['pass', 'drop'])
    expect(nodeOutputPorts('httpRequest', {}).map((p) => p.label)).toEqual(['2xx', 'non-2xx'])
    expect(nodeOutputPorts('timeRange', {}).map((p) => p.label)).toEqual(['inside', 'outside'])
    expect(nodeOutputPorts('exec', {}).map((p) => p.label)).toEqual(['ok', 'non-0'])
    expect(nodeOutputPorts('trigger', {}).map((p) => p.label)).toEqual(['first', 'repeat'])
    expect(nodeOutputPorts('httpIn', {}).map((p) => p.label)).toEqual(['hit', 'miss'])
  })

  it('handleId 与 fromPort 互转', () => {
    expect(handleIdToPort(undefined)).toBe(0)
    expect(handleIdToPort('p-3')).toBe(3)
    expect(portToHandleId(0)).toBeUndefined()
    expect(portToHandleId(2)).toBe('p-2')
  })

  it('终点节点无输出端口，钩子输入保留单端口', () => {
    for (const kind of ['debug', 'hookOut', 'comment'] as const) {
      expect(nodeOutputPorts(kind, {})).toEqual([])
    }
    expect(nodeOutputPorts('hookIn', {})).toEqual([{ port: 0, label: '' }])
  })
})
