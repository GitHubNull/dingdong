// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

import { i18n } from '@/i18n'
import { pipelineStore } from '@/stores/pipeline'
import type { PipelineScript } from '@/services/api/pipelineTypes'
import ScriptManager from './ScriptManager.vue'

function makeScript(overrides: Partial<PipelineScript> & { id: string }): PipelineScript {
  return {
    name: overrides.id,
    source: 'func transform(in *NodeInput) (*NodeOutput, error) { return nil, nil }',
    files: [],
    description: '',
    enabled: true,
    order: 1,
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...overrides
  }
}

const fixtures: PipelineScript[] = [
  makeScript({
    id: 'a',
    name: 'beta',
    description: '计算 sign',
    order: 2,
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z'
  }),
  makeScript({
    id: 'b',
    name: 'alpha',
    order: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-03-01T00:00:00.000Z'
  }),
  makeScript({
    id: 'c',
    name: 'gamma token',
    order: 3,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z'
  })
]

function resetStore(scripts: PipelineScript[]): void {
  pipelineStore.config.value = { version: 2, enabled: false, graphs: [], scripts }
  pipelineStore.goAvailable.value = true
}

function mountManager() {
  return mount(ScriptManager, {
    props: { modelValue: true },
    global: {
      plugins: [i18n],
      stubs: { teleport: true, transition: true }
    }
  })
}

async function pickSortField(wrapper: ReturnType<typeof mountManager>, labelKey: string): Promise<void> {
  await wrapper.find('.script-sort-select .g-select').trigger('click')
  const label = i18n.global.t(labelKey)
  const option = wrapper.findAll('.g-select__option').find(el => el.text() === label)
  expect(option).toBeTruthy()
  await option!.trigger('click')
}

describe('ScriptManager', () => {
  beforeEach(() => {
    resetStore(fixtures.map((item) => ({ ...item })))
  })

  it('紧凑页头、代码编辑器撑满剩余高度、描述为多行文本框、列表行内带启用与删除', async () => {
    const wrapper = mountManager()
    await flushPromises()

    expect(wrapper.find('.g-modal').classes()).toContain('g-modal--compact-header')
    expect(wrapper.findAll('.script-item')).toHaveLength(3)
    expect(wrapper.findAll('.script-item input[type="checkbox"]')).toHaveLength(3)
    expect(wrapper.findAll('.script-item .script-delete')).toHaveLength(3)

    await wrapper.findAll('.script-item')[1].trigger('click')
    expect(wrapper.find('.g-code-editor').classes()).toContain('g-code-editor--fill')
    expect(wrapper.findAll('.script-editor textarea')).toHaveLength(2)
    expect(wrapper.find('.script-item--active').text()).toContain('beta')
    wrapper.unmount()
  })

  it('搜索过滤与排序（字段 + 升降序）', async () => {
    const wrapper = mountManager()
    await flushPromises()
    const names = () => wrapper.findAll('.script-name').map((el) => el.text())
    expect(names()).toEqual(['alpha', 'beta', 'gamma token'])

    await wrapper.find('.script-filter input').setValue('token')
    expect(names()).toEqual(['gamma token'])
    await wrapper.find('.script-filter input').setValue('')
    expect(names()).toEqual(['alpha', 'beta', 'gamma token'])

    await pickSortField(wrapper, 'pipeline.script.sortName')
    await wrapper.find('.script-sort-dir').trigger('click')
    expect(names()).toEqual(['gamma token', 'beta', 'alpha'])

    await pickSortField(wrapper, 'pipeline.script.sortUpdatedAt')
    await wrapper.find('.script-sort-dir').trigger('click')
    expect(names()).toEqual(['gamma token', 'beta', 'alpha'])
    wrapper.unmount()
  })

  it('行内切换启用状态并确认删除', async () => {
    const wrapper = mountManager()
    await flushPromises()

    await wrapper.findAll('.script-item input[type="checkbox"]')[0].setValue(false)
    expect(pipelineStore.config.value.scripts.find((s) => s.id === 'b')?.enabled).toBe(false)
    expect(wrapper.findAll('.script-item')[0].classes()).toContain('script-item--disabled')

    await wrapper.findAll('.script-item .script-delete')[2].trigger('click')
    expect(wrapper.find('.g-confirm').exists()).toBe(true)
    await wrapper.find('.g-confirm__button--confirm').trigger('click')
    await flushPromises()
    expect(pipelineStore.config.value.scripts.map((s) => s.id)).toEqual(['a', 'b'])
    expect(wrapper.findAll('.script-item')).toHaveLength(2)
    wrapper.unmount()
  })

  it('新建脚本自动分配序号并选中；编辑内容刷新 updatedAt', async () => {
    const wrapper = mountManager()
    await flushPromises()

    await wrapper.find('.new-btn').trigger('click')
    const created = pipelineStore.config.value.scripts.at(-1)!
    expect(created.order).toBe(4)
    expect(created.enabled).toBe(true)
    expect(created.createdAt).not.toBe('')
    expect(wrapper.findAll('.script-item')).toHaveLength(4)

    await wrapper.findAll('.script-item')[1].trigger('click')
    const beta = () => pipelineStore.config.value.scripts.find((s) => s.id === 'a')!
    const before = beta().updatedAt
    await wrapper.find('.script-editor .g-textarea-wrapper textarea').setValue('新的描述')
    await nextTick()
    expect(beta().updatedAt).not.toBe(before)
    wrapper.unmount()
  })
})
