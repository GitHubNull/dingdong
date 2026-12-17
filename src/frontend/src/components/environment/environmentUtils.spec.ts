import { describe, expect, it } from 'vitest'

import { createEnvVariable } from '@/services/api/environmentTypes'
import {
  DEFAULT_GO_SCRIPT,
  filterEnvironmentVariables,
  hasValidationErrors,
  isDecimalText,
  moveEnvironmentVariable,
  validateEnvVariableDraft
} from './environmentUtils'

function variable(name: string, overrides: Record<string, unknown> = {}) {
  return createEnvVariable({ id: `id-${name}`, name, ...overrides })
}

describe('environmentUtils', () => {
  it('recognizes decimal increment values only', () => {
    expect(isDecimalText('12')).toBe(true)
    expect(isDecimalText(' -3.5 ')).toBe(true)
    expect(isDecimalText('+.5')).toBe(true)
    expect(isDecimalText('')).toBe(false)
    expect(isDecimalText('abc')).toBe(false)
    expect(isDecimalText('1.')).toBe(false)
    expect(isDecimalText('.')).toBe(false)
  })

  it('filters variables by name, value, defaultValue and description ignoring case', () => {
    const list = [
      variable('token', { value: 'ABC', description: '认证令牌' }),
      variable('host', { defaultValue: 'dev.local' })
    ]
    expect(filterEnvironmentVariables(list, '  ')).toHaveLength(2)
    expect(filterEnvironmentVariables(list, 'TOKEN').map((v) => v.name)).toEqual(['token'])
    expect(filterEnvironmentVariables(list, 'abc').map((v) => v.name)).toEqual(['token'])
    expect(filterEnvironmentVariables(list, 'dev.LOCAL').map((v) => v.name)).toEqual(['host'])
    expect(filterEnvironmentVariables(list, '认证').map((v) => v.name)).toEqual(['token'])
    expect(filterEnvironmentVariables(list, 'missing')).toEqual([])
  })

  it('moves variables within bounds and rejects out-of-range moves', () => {
    const list = [variable('a'), variable('b'), variable('c')]
    expect(moveEnvironmentVariable(list, 'id-c', -1)).toBe(true)
    expect(list.map((v) => v.name)).toEqual(['a', 'c', 'b'])
    expect(moveEnvironmentVariable(list, 'id-a', 1)).toBe(true)
    expect(list.map((v) => v.name)).toEqual(['c', 'a', 'b'])
    expect(moveEnvironmentVariable(list, 'id-c', -1)).toBe(false)
    expect(moveEnvironmentVariable(list, 'id-b', 1)).toBe(false)
    expect(moveEnvironmentVariable(list, 'missing', 1)).toBe(false)
    expect(list.map((v) => v.name)).toEqual(['c', 'a', 'b'])
  })

  it('validates draft fields for name, length, increment values, script and description', () => {
    const valid = variable('token')
    expect(hasValidationErrors(validateEnvVariableDraft(valid, []))).toBe(false)
    expect(validateEnvVariableDraft(valid, ['token']).name).toBe('duplicate')
    expect(validateEnvVariableDraft(variable('1bad'), []).name).toBe('invalid')
    expect(validateEnvVariableDraft(variable('x'.repeat(129)), []).name).toBe('tooLong')
    expect(validateEnvVariableDraft(variable(''), []).name).toBe('required')
    expect(validateEnvVariableDraft(valid, ['token'], 'token').name).toBeNull()

    const random = variable('rand', { autoUpdateType: 'randomText', length: 0 })
    expect(validateEnvVariableDraft(random, []).length).toBe('range')
    expect(validateEnvVariableDraft({ ...random, length: 4096 }, []).length).toBeNull()
    expect(validateEnvVariableDraft({ ...random, length: 4097 }, []).length).toBe('range')
    expect(validateEnvVariableDraft({ ...random, length: 1.5 }, []).length).toBe('range')

    const counter = variable('n', {
      autoUpdateType: 'incrementNumber',
      value: 'abc',
      defaultValue: '1.2.3'
    })
    const counterValidation = validateEnvVariableDraft(counter, [])
    expect(counterValidation.value).toBe('decimal')
    expect(counterValidation.defaultValue).toBe('decimal')
    expect(
      validateEnvVariableDraft({ ...counter, value: '', defaultValue: '-2.5' }, []).value
    ).toBeNull()
    expect(
      validateEnvVariableDraft({ ...counter, value: '1', defaultValue: '' }, []).defaultValue
    ).toBeNull()

    const script = variable('s', { autoUpdateType: 'goScript', script: '   ' })
    expect(validateEnvVariableDraft(script, []).script).toBe('required')
    expect(validateEnvVariableDraft({ ...script, script: DEFAULT_GO_SCRIPT }, []).script).toBeNull()

    const description = variable('d', { description: 'x'.repeat(1025) })
    expect(validateEnvVariableDraft(description, []).description).toBe('tooLong')
    expect(DEFAULT_GO_SCRIPT).toContain('func generate')
  })
})
