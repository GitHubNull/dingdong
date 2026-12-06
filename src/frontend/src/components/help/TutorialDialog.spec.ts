// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

import TutorialDialog from './TutorialDialog.vue'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))

const CHAPTER_IDS = ['quickStart', 'capture', 'intercept', 'repeater', 'intruder', 'filter', 'more']

function mountDialog(modelValue = true) {
  return mount(TutorialDialog, {
    attachTo: document.body,
    props: { modelValue },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

describe('TutorialDialog', () => {
  it('renders all chapter entries in the nav', () => {
    const wrapper = mountDialog()
    const items = wrapper.findAll('.tutorial-dialog__nav-item')
    expect(items).toHaveLength(CHAPTER_IDS.length)
    expect(items.map((item) => item.text())).toEqual(
      CHAPTER_IDS.map((id) => `help.tutorial.chapters.${id}.title`)
    )
  })

  it('shows the quick start chapter by default and switches on click', async () => {
    const wrapper = mountDialog()
    expect(wrapper.get('.tutorial-dialog__heading').text()).toBe(
      'help.tutorial.chapters.quickStart.title'
    )
    expect(wrapper.get('.tutorial-dialog__image').attributes('alt')).toBe(
      'help.tutorial.chapters.quickStart.imageAlt'
    )

    await wrapper.findAll('.tutorial-dialog__nav-item')[1].trigger('click')
    expect(wrapper.get('.tutorial-dialog__heading').text()).toBe(
      'help.tutorial.chapters.capture.title'
    )
    expect(wrapper.get('.tutorial-dialog__image').attributes('src')).toBeTruthy()
    expect(wrapper.get('.tutorial-dialog__body').text()).toBe(
      'help.tutorial.chapters.capture.body'
    )
  })

  it('emits update:modelValue when the modal closes', async () => {
    const wrapper = mountDialog()
    await wrapper.get('.g-modal__close:not(.g-modal__maximize)').trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
  })

  it('resets to the first chapter after close and reopen', async () => {
    const wrapper = mountDialog()
    await wrapper.findAll('.tutorial-dialog__nav-item')[3].trigger('click')
    expect(wrapper.get('.tutorial-dialog__heading').text()).toBe(
      'help.tutorial.chapters.repeater.title'
    )

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(wrapper.get('.tutorial-dialog__heading').text()).toBe(
      'help.tutorial.chapters.quickStart.title'
    )
  })

  it('emits replay from the footer action', async () => {
    const wrapper = mountDialog()
    const replayButton = wrapper.findAll('.g-button').find((button) => button.text() === 'help.onboarding.replay')
    expect(replayButton).toBeTruthy()
    await replayButton!.trigger('click')
    expect(wrapper.emitted('replay')).toHaveLength(1)
  })
})
