import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('@/stores/comparer', () => ({
  comparerStore: { sendToComparer: vi.fn() }
}))

import { BRIDGE_CLIENT } from './pluginBridge'

const source = readFileSync(fileURLToPath(new URL('./pluginBridge.ts', import.meta.url)), 'utf-8')

function clientMethods(): string[] {
  // getDialogContext 为客户端本地实现（读 handshake 下发的 __dialog），不经宿主路由
  const CLIENT_ONLY = new Set(['getDialogContext'])
  return [...BRIDGE_CLIENT.matchAll(/(\w+): function/g)]
    .map((m) => m[1])
    .filter((name) => !CLIENT_ONLY.has(name))
    .sort()
}

function routeCases(): string[] {
  // case 'xxx': 只出现在宿主 routeRequest 的 switch 中（模板字符串内无此形态）
  return [...source.matchAll(/case '(\w+)':/g)].map((m) => m[1]).sort()
}

describe('pluginBridge 桥能力防漂移', () => {
  it('BRIDGE_CLIENT 暴露的方法与 routeRequest 处理的 case 逐一对齐', () => {
    expect(clientMethods()).toEqual(routeCases())
  })

  it('桥能力包含 sendToComparer(text, label?)', () => {
    expect(clientMethods()).toContain('sendToComparer')
    expect(BRIDGE_CLIENT).toContain("request('sendToComparer'")
  })

  it('宿主路由把 sendToComparer 投递到 comparerStore 并回执 sent', () => {
    expect(source).toContain("case 'sendToComparer'")
    expect(source).toContain('comparerStore.sendToComparer')
    expect(source).toContain('{ sent: true }')
  })
})
