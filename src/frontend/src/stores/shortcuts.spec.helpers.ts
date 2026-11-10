/**
 * shortcuts store 单测辅助：伪键盘事件构造、微任务冲刷、分发器监听器捕获。
 * 仅供 *.spec.ts 使用，不参与应用打包。
 */

import { expect, vi } from 'vitest'

import { shortcutsStore } from './shortcuts'

export function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

interface FakeKeyEvent {
  code: string
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  metaKey?: boolean
  target?: EventTarget | null
  preventDefault?: () => void
  stopPropagation?: () => void
}

export function fakeKeyEvent(init: FakeKeyEvent): KeyboardEvent {
  return {
    code: init.code,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    shiftKey: init.shiftKey ?? false,
    metaKey: init.metaKey ?? false,
    target: init.target ?? document.body,
    preventDefault: init.preventDefault ?? vi.fn(),
    stopPropagation: init.stopPropagation ?? vi.fn(),
  } as unknown as KeyboardEvent
}

/** 安装分发器并捕获其 keydown 捕获阶段监听器。 */
export function keydownHandler(): (event: KeyboardEvent) => void {
  const spy = vi.spyOn(document, 'addEventListener')
  shortcutsStore.installDispatcher()
  const call = spy.mock.calls.find(([type, , options]) => type === 'keydown' && options === true)
  spy.mockRestore()
  expect(call, 'keydown capture listener should be installed').toBeDefined()
  return call![1] as (event: KeyboardEvent) => void
}
