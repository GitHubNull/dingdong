import { describe, expect, it } from 'vitest'

import {
  autoUpdateNeedsLength,
  createEnvEnvironment,
  createEnvVariable,
  defaultEnvironmentConfig,
  environmentEffectiveVariables,
  normalizeEnvironmentConfig,
  validateVariableName,
  type EnvironmentConfig,
  type EnvVariable
} from './environmentTypes'

function variable(name: string, value = ''): EnvVariable {
  return createEnvVariable({ id: `id-${name}`, name, value })
}

describe('environmentTypes', () => {
  it('default config is simple mode with history and repeater scopes', () => {
    const config = defaultEnvironmentConfig()
    expect(config.version).toBe(1)
    expect(config.mode).toBe('simple')
    expect(config.scopes).toEqual({
      history: true,
      repeater: true,
      intruder: false,
      authz: false
    })
    expect(config.variables).toEqual([])
    expect(config.environments).toEqual([])
    expect(config.activeEnvironmentId).toBeNull()
  })

  it('creates variables and environments with reference defaults', () => {
    const created = createEnvVariable()
    expect(created.id).not.toBe('')
    expect(created.type).toBe('all')
    expect(created.autoUpdateType).toBe('none')
    expect(created.length).toBe(16)
    expect(created.enabled).toBe(true)
    expect(created.persistent).toBe(true)

    const overridden = createEnvVariable({ name: 'token', enabled: false })
    expect(overridden.name).toBe('token')
    expect(overridden.enabled).toBe(false)

    const env = createEnvEnvironment('开发')
    expect(env.name).toBe('开发')
    expect(env.id).not.toBe('')
    expect(env.variables).toEqual([])
  })

  it('normalizes partial or malformed config with defaults', () => {
    const normalized = normalizeEnvironmentConfig({
      mode: 'advanced',
      scopes: { repeater: false, authz: true },
      variables: [{ name: 'token', autoUpdateType: 'unknown', length: 0 }],
      environments: [
        { id: '', name: '  ', variables: [] },
        { id: 'env-b', name: '生产', variables: [{ id: 'v1', name: 'host', enabled: false }] }
      ],
      activeEnvironmentId: 'missing'
    })
    expect(normalized.version).toBe(1)
    expect(normalized.mode).toBe('advanced')
    expect(normalized.scopes).toEqual({
      history: true,
      repeater: false,
      intruder: false,
      authz: true
    })
    expect(normalized.variables[0].id).not.toBe('')
    expect(normalized.variables[0].autoUpdateType).toBe('none')
    expect(normalized.variables[0].length).toBe(16)
    expect(normalized.environments[0].name).toBe('环境 1')
    expect(normalized.environments[1].variables[0].enabled).toBe(false)
    expect(normalized.activeEnvironmentId).toBe(normalized.environments[0].id)

    expect(normalizeEnvironmentConfig(null)).toEqual(defaultEnvironmentConfig())
  })

  it('keeps a valid active environment id and falls back to first environment', () => {
    const config = normalizeEnvironmentConfig({
      mode: 'advanced',
      environments: [
        { id: 'env-a', name: 'A', variables: [] },
        { id: 'env-b', name: 'B', variables: [] }
      ],
      activeEnvironmentId: 'env-b'
    })
    expect(config.activeEnvironmentId).toBe('env-b')
    expect(normalizeEnvironmentConfig({ mode: 'advanced' }).activeEnvironmentId).toBeNull()
  })

  it('validates variable names consistently with backend rules', () => {
    expect(validateVariableName('', [])).toBe('required')
    expect(validateVariableName('1token', [])).toBe('invalid')
    expect(validateVariableName('a-b', [])).toBe('invalid')
    expect(validateVariableName('_token_1', [])).toBeNull()
    expect(validateVariableName('x'.repeat(129), [])).toBe('tooLong')
    expect(validateVariableName(' token ', ['token'])).toBe('duplicate')
    expect(validateVariableName('token', ['token'], 'token')).toBeNull()
  })

  it('reports which auto-update types need a length', () => {
    expect(autoUpdateNeedsLength('randomNumber')).toBe(true)
    expect(autoUpdateNeedsLength('randomText')).toBe(true)
    expect(autoUpdateNeedsLength('uuid')).toBe(false)
    expect(autoUpdateNeedsLength('goScript')).toBe(false)
  })

  it('returns effective variables for simple and advanced modes', () => {
    const simple: EnvironmentConfig = {
      ...defaultEnvironmentConfig(),
      variables: [variable('simple', '1')],
      environments: [{ id: 'env-a', name: 'A', variables: [variable('host', 'a')] }],
      activeEnvironmentId: 'env-a'
    }
    expect(environmentEffectiveVariables(simple).map((v) => v.name)).toEqual(['simple'])

    const advanced: EnvironmentConfig = {
      ...simple,
      mode: 'advanced',
      environments: [
        { id: 'env-a', name: 'A', variables: [variable('host', 'a')] },
        { id: 'env-b', name: 'B', variables: [variable('host', 'b')] }
      ],
      activeEnvironmentId: 'env-b'
    }
    expect(environmentEffectiveVariables(advanced)[0].value).toBe('b')

    const fallback = { ...advanced, activeEnvironmentId: 'missing' }
    expect(environmentEffectiveVariables(fallback)[0].value).toBe('a')
    expect(environmentEffectiveVariables({ ...advanced, environments: [] })).toEqual([])
  })
})
