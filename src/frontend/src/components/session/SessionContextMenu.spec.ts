// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import type { SessionMenuEntry } from '@/components/request-list/sessionSendMenuModel'
import SessionContextMenu from './SessionContextMenu.vue'

const t = i18n.global.t

function entry(overrides: Partial<SessionMenuEntry> = {}): SessionMenuEntry {
  return { id: 's1', name: 'admin', group: '', active: false, enabled: true, ...overrides }
}

function mountMenu(sessions: SessionMenuEntry[]) {
  return mount(SessionContextMenu, {
    props: { show: true, x: 10, y: 10, sessions },
    global: { plugins: [i18n] },
    attachTo: document.body
  })
}

function findItem(text: string): HTMLElement | null {
  const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  return items.find((el) => (el.textContent ?? '').includes(text)) ?? null
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('SessionContextMenu', () => {
  it('renders reference menu structure and picks a session for replace', async () => {
    const wrapper = mountMenu([
      entry({ id: 'a', name: 'admin', group: 'e2e', active: true }),
      entry({ id: 'b', name: 'user', group: 'e2e' }),
      entry({ id: 'c', name: 'guest' })
    ])

    const text = document.body.textContent ?? ''
    for (const key of ['switch', 'replace', 'importMessage', 'updateMessage', 'collect']) {
      expect(text).toContain(t(`session.menu.${key}`))
    }

    findItem(t('session.menu.replace'))!.click()
    await wrapper.vm.$nextTick()
    expect(document.body.textContent).toContain('── e2e ──')
    expect(document.body.textContent).toContain(t('session.menu.activeSuffix'))

    // 激活项锁定：点击不产生 pick
    document.body.querySelector<HTMLElement>('button[title="admin"]')!.click()
    expect(wrapper.emitted('pick')).toBeUndefined()

    document.body.querySelector<HTMLElement>('button[title="user"]')!.click()
    expect(wrapper.emitted('pick')).toEqual([['b']])
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('hides session submenus when there are no enabled sessions', () => {
    const wrapper = mountMenu([])
    const text = document.body.textContent ?? ''
    expect(text).toContain(t('session.menu.importMessage'))
    expect(text).toContain(t('session.menu.collect'))
    expect(text).not.toContain(t('session.menu.switch'))
    expect(text).not.toContain(t('session.menu.replace'))
    expect(text).not.toContain(t('session.menu.updateMessage'))
    wrapper.unmount()
  })

  it('switch submenu offers deactivate and emits it', async () => {
    const wrapper = mountMenu([entry({ id: 'a', name: 'admin', active: true })])
    findItem(t('session.menu.switch'))!.click()
    await wrapper.vm.$nextTick()

    const deactivate = findItem(t('session.menu.deactivate'))
    expect(deactivate).not.toBeNull()
    deactivate!.click()
    expect(wrapper.emitted('deactivate')).toBeTruthy()
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('update submenu keeps the active session clickable', async () => {
    const wrapper = mountMenu([entry({ id: 'a', name: 'admin', active: true })])
    findItem(t('session.menu.updateMessage'))!.click()
    await wrapper.vm.$nextTick()

    document.body.querySelector<HTMLElement>('button[title="admin"]')!.click()
    expect(wrapper.emitted('update')).toEqual([['a']])
    expect(wrapper.emitted('close')).toBeTruthy()
    wrapper.unmount()
  })

  it('emits import/collect leaves and closes on overlay click and Escape', () => {
    const wrapper = mountMenu([entry()])
    findItem(t('session.menu.importMessage'))!.click()
    expect(wrapper.emitted('import')).toBeTruthy()

    const overlay = document.body.querySelector<HTMLElement>('.fixed.inset-0')
    overlay!.click()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')!.length).toBeGreaterThanOrEqual(3)
    wrapper.unmount()
  })
})
