import { describe, expect, it } from 'vitest'
import { useInterceptRulesDraft } from './useInterceptRulesDraft'
import type { InterceptConfig } from '@/services/api'

const makeConfig = (): InterceptConfig => ({
  version: 2,
  request: {
    enabled: true,
    rules: [
      { id: 'r1', enabled: true, operator: 'and', matchType: 'url', relationship: 'matches', condition: 'example' },
      { id: 'r2', enabled: true, operator: 'or', matchType: 'httpMethod', relationship: 'matches', condition: 'POST' }
    ]
  },
  response: { enabled: false, rules: [] },
  websocket: {
    interceptClientToServer: true,
    interceptServerToClient: true,
    onlyInScope: false
  },
  editing: {
    updateContentLengthOnRequest: true,
    updateContentLengthOnResponse: true
  },
  startup: 'disable' as const
})

describe('useInterceptRulesDraft', () => {
  it('clones the incoming config and resets without mutating the source', () => {
    const source = makeConfig()
    const draft = useInterceptRulesDraft(() => source)
    draft.toggleRule('r1', false)
    expect(source.request.rules[0].enabled).toBe(true)
    expect(draft.firstEnabledId('request')).toBe('r2')

    draft.reset()
    expect(draft.draft.value.request.rules[0].enabled).toBe(true)
    expect(draft.activeTab.value).toBe('request')
  })

  it('adds, edits, reorders and removes rules', () => {
    const draft = useInterceptRulesDraft(makeConfig)

    draft.openAdd('request')
    expect(draft.editingExisting.value).toBe(false)
    draft.saveEditing({
      id: '',
      enabled: true,
      operator: 'and',
      matchType: 'url',
      relationship: 'matches',
      condition: 'new-rule'
    })
    expect(draft.draft.value.request.rules).toHaveLength(3)
    const addedId = draft.draft.value.request.rules[2].id
    expect(draft.selectedIds.request).toBe(addedId)

    draft.selectRule('r1')
    draft.moveSelected(1)
    expect(draft.draft.value.request.rules.map(rule => rule.id)).toEqual(['r2', 'r1', addedId])

    draft.openEdit()
    expect(draft.editingExisting.value).toBe(true)
    expect(draft.editingRule.value?.id).toBe('r1')
    draft.saveEditing({
      ...draft.editingRule.value!,
      condition: 'edited'
    })
    expect(draft.draft.value.request.rules.find(rule => rule.id === 'r1')?.condition).toBe('edited')

    draft.removeSelected()
    expect(draft.draft.value.request.rules.some(rule => rule.id === 'r1')).toBe(false)
  })

  it('switches sections and validates enabled rules only', () => {
    const draft = useInterceptRulesDraft(makeConfig)
    draft.setSectionEnabled('response', true)
    draft.openAdd('response')
    draft.saveEditing({
      id: '',
      enabled: true,
      operator: 'and',
      matchType: 'statusCode',
      relationship: 'matches',
      condition: '200'
    })
    expect(draft.validate()).toBe('')

    draft.toggleRule(draft.draft.value.response.rules[0].id, true)
    draft.draft.value.response.rules[0].condition = '('
    expect(draft.validate()).not.toBe('')

    draft.draft.value.response.rules[0].condition = ''
    expect(draft.validate()).not.toBe('')

    draft.draft.value.response.rules[0].enabled = false
    expect(draft.validate()).toBe('')
  })

  it('hides the connector for the first enabled rule', () => {
    const draft = useInterceptRulesDraft(makeConfig)
    draft.selectRule('r1')
    draft.openEdit()
    expect(draft.editFirstEnabled.value).toBe(true)
    draft.selectRule('r2')
    draft.openEdit()
    expect(draft.editFirstEnabled.value).toBe(false)

    draft.openAdd('request')
    expect(draft.editFirstEnabled.value).toBe(false)

    const empty = useInterceptRulesDraft(() => ({
      ...makeConfig(),
      request: { enabled: true, rules: [] }
    }))
    empty.openAdd('request')
    expect(empty.editFirstEnabled.value).toBe(true)
  })
})
