// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import { loadStoredSettings } from '@/services/settingsStorage'
import { codeFontSettings, resetCodeFont } from '@/stores/codeFont'
import { createDefaultSettings } from '@/components/modules/settingsConfig'
import UISettings from './UISettings.vue'

const mountSettings = () =>
  mount(UISettings, {
    props: { modelValue: createDefaultSettings().ui },
    global: { plugins: [i18n] },
  })

beforeEach(() => {
  localStorage.clear()
  resetCodeFont()
})

describe('UISettings 字体设置', () => {
  it('渲染字体区（字体族下拉 + 两个滑块）', () => {
    const wrapper = mountSettings()

    expect(wrapper.findAll('select')).toHaveLength(2)
    expect(wrapper.findAll('input[type="range"]')).toHaveLength(2)
    expect(wrapper.text()).toContain('字体设置')
  })

  it('修改字号与行高后全局 store 与持久化同步更新', async () => {
    const wrapper = mountSettings()
    const ranges = wrapper.findAll('input[type="range"]')

    await ranges[0].setValue('16')
    await ranges[1].setValue('1.8')

    expect(codeFontSettings.size).toBe(16)
    expect(codeFontSettings.lineHeight).toBe(1.8)
    const ui = loadStoredSettings().ui as Record<string, unknown>
    expect(ui.codeFont).toMatchObject({ size: 16, lineHeight: 1.8 })
  })

  it('修改字体族后全局 store 与持久化同步更新', async () => {
    const wrapper = mountSettings()
    const selects = wrapper.findAll('select')

    await selects[1].setValue('Monaco, Consolas, monospace')

    expect(codeFontSettings.family).toBe('Monaco, Consolas, monospace')
    const ui = loadStoredSettings().ui as Record<string, unknown>
    expect(ui.codeFont).toMatchObject({ family: 'Monaco, Consolas, monospace' })
  })

  it('语言选择仍通过 update:modelValue 上抛', async () => {
    const wrapper = mountSettings()

    await wrapper.findAll('select')[0].setValue('en-US')

    const emitted = wrapper.emitted('update:modelValue') ?? []
    expect(emitted.length).toBeGreaterThan(0)
    expect((emitted.at(-1)?.[0] as { language: string }).language).toBe('en-US')
  })
})
