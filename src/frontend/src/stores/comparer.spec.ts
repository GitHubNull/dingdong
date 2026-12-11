// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})
import { comparerStore } from './comparer'
import { navigationStore } from './navigation'

async function flushDebounce(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, 350))
}

describe('comparerStore', () => {
  beforeEach(() => {
    comparerStore.clearSide('left')
    comparerStore.clearSide('right')
    comparerStore.mode.value = 'words'
  })

  it('addItem 追加条目并自动激活', () => {
    const a = comparerStore.addItem('left', 'hello world', 'paste')
    const b = comparerStore.addItem('left', 'hello there', 'paste')
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([a.id, b.id])
    expect(comparerStore.activeLeftId.value).toBe(b.id)
    expect(comparerStore.activeLeft.value?.text).toBe('hello there')
  })

  it('removeItem 删除激活项后激活顺延到末条', () => {
    const a = comparerStore.addItem('right', 'a', 'paste')
    const b = comparerStore.addItem('right', 'b', 'paste')
    comparerStore.setActive('right', a.id)
    comparerStore.removeItem('right', a.id)
    expect(comparerStore.activeRightId.value).toBe(b.id)
    comparerStore.removeItem('right', b.id)
    expect(comparerStore.activeRightId.value).toBeNull()
  })

  it('clearSide 清空条目并失活', () => {
    comparerStore.addItem('left', 'x', 'paste')
    comparerStore.clearSide('left')
    expect(comparerStore.leftItems.value).toEqual([])
    expect(comparerStore.activeLeftId.value).toBeNull()
  })

  it('双侧激活后防抖出对比结果与相似度', async () => {
    comparerStore.addItem('left', 'name=alice age=20', 'paste')
    comparerStore.addItem('right', 'name=bob age=20', 'paste')
    expect(comparerStore.compareResult.value).toBeNull()
    await flushDebounce()
    const r = comparerStore.compareResult.value
    expect(r?.kind).toBe('words')
    if (r?.kind === 'words') {
      expect(r.data.added).toBe(1)
      expect(r.data.removed).toBe(1)
    }
    expect(comparerStore.similarity.value).toBeGreaterThan(0)
  })

  it('lines/bytes 模式切换改变结果类型', async () => {
    comparerStore.addItem('left', 'a\nb', 'paste')
    comparerStore.addItem('right', 'a\nc', 'paste')
    comparerStore.setMode('lines')
    await flushDebounce()
    expect(comparerStore.compareResult.value?.kind).toBe('lines')
    comparerStore.setMode('bytes')
    await flushDebounce()
    expect(comparerStore.compareResult.value?.kind).toBe('bytes')
  })

  it('sendToComparer 默认入左侧、自动激活并切换模块', () => {
    comparerStore.sendToComparer('GET / HTTP/1.1', { label: 'req-1' })
    expect(comparerStore.leftItems.value).toHaveLength(1)
    expect(comparerStore.leftItems.value[0].source).toBe('send')
    expect(comparerStore.leftItems.value[0].label).toBe('req-1')
    expect(comparerStore.activeLeftId.value).toBe(comparerStore.leftItems.value[0].id)
    expect(navigationStore.currentMenu.value).toBe('comparer')
  })

  it('mode 切换生效（localStorage 不可用时静默跳过持久化）', () => {
    comparerStore.setMode('bytes')
    expect(comparerStore.mode.value).toBe('bytes')
    comparerStore.setMode('words')
    expect(comparerStore.mode.value).toBe('words')
  })

  it('layout 切换生效并持久化', () => {
    comparerStore.setLayout('top-bottom')
    expect(comparerStore.layout.value).toBe('top-bottom')
    expect(localStorage.getItem('dingdong_comparer_layout')).toBe('top-bottom')
    comparerStore.setLayout('left-right')
    expect(comparerStore.layout.value).toBe('left-right')
  })

  it('renameItem 重命名激活条目', () => {
    const item = comparerStore.addItem('left', 'x', 'paste')
    comparerStore.renameItem('left', item.id, '  登录请求  ')
    expect(comparerStore.leftItems.value[0].label).toBe('登录请求')
  })

  it('超长文本截断标记', () => {
    const big = 'x'.repeat(200_001)
    const item = comparerStore.addItem('left', big, 'paste')
    expect(item.truncated).toBe(true)
    expect(item.text.length).toBe(200_000)
  })

  it('moveItems 同侧向后重排并修正插入索引', () => {
    const a = comparerStore.addItem('left', 'a', 'paste')
    const b = comparerStore.addItem('left', 'b', 'paste')
    const c = comparerStore.addItem('left', 'c', 'paste')
    const d = comparerStore.addItem('left', 'd', 'paste')
    // 把 b 移到 c 之后（视觉位置 3，即 d 之前）
    comparerStore.moveItems([b.id], 'left', 3)
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([a.id, c.id, b.id, d.id])
    expect(comparerStore.activeLeftId.value).toBe(b.id)
  })

  it('moveItems 同侧向前重排', () => {
    const a = comparerStore.addItem('left', 'a', 'paste')
    const b = comparerStore.addItem('left', 'b', 'paste')
    const c = comparerStore.addItem('left', 'c', 'paste')
    comparerStore.moveItems([c.id], 'left', 0)
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([c.id, a.id, b.id])
    expect(comparerStore.activeLeftId.value).toBe(c.id)
  })

  it('moveItems 跨侧多块保序移动并更新两侧激活项', () => {
    const a = comparerStore.addItem('left', 'a', 'paste')
    const b = comparerStore.addItem('left', 'b', 'paste')
    const c = comparerStore.addItem('left', 'c', 'paste')
    const d = comparerStore.addItem('left', 'd', 'paste')
    const r1 = comparerStore.addItem('right', 'r1', 'paste')
    const r2 = comparerStore.addItem('right', 'r2', 'paste')
    comparerStore.setActive('left', b.id)
    comparerStore.setActive('right', r2.id)

    comparerStore.moveItems([b.id, c.id], 'right', 1)
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([a.id, d.id])
    expect(comparerStore.rightItems.value.map(i => i.id)).toEqual([r1.id, b.id, c.id, r2.id])
    expect(comparerStore.rightItems.value[1].text).toBe('b')
    expect(comparerStore.rightItems.value[2].text).toBe('c')
    expect(comparerStore.activeRightId.value).toBe(b.id)
    expect(comparerStore.activeLeftId.value).toBe(d.id)
  })

  it('moveItems 越界收敛与空数组幂等', () => {
    const a = comparerStore.addItem('left', 'a', 'paste')
    const b = comparerStore.addItem('left', 'b', 'paste')
    comparerStore.moveItems([], 'left', 0)
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([a.id, b.id])
    comparerStore.moveItems([b.id], 'right', 99)
    expect(comparerStore.leftItems.value.map(i => i.id)).toEqual([a.id])
    expect(comparerStore.rightItems.value.map(i => i.id)).toEqual([b.id])
  })
})
