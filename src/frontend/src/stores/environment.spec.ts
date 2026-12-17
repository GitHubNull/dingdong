// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ScopedSettingsDto } from '@/services/api'
import {
  createEnvVariable,
  defaultEnvironmentConfig,
  type EnvironmentConfig
} from '@/services/api/environmentTypes'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  getScopedSettings: vi.fn(),
  saveScopedSettings: vi.fn(),
  clearScopedProject: vi.fn(),
  environmentExportYaml: vi.fn(),
  environmentImportYaml: vi.fn(),
  environmentTestScript: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  notifyScoped: vi.fn()
}))

vi.mock('@/services/api', () => ({
  apiService: {
    getScopedSettings: mocks.getScopedSettings,
    saveScopedSettings: mocks.saveScopedSettings,
    clearScopedProject: mocks.clearScopedProject,
    environmentExportYaml: mocks.environmentExportYaml,
    environmentImportYaml: mocks.environmentImportYaml,
    environmentTestScript: mocks.environmentTestScript
  }
}))

vi.mock('@/composables/useToast', () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    warning: mocks.toastWarning
  }
}))

vi.mock('@/i18n', () => ({
  i18n: { global: { t: (key: string, params?: Record<string, unknown>) => `${key}:${JSON.stringify(params ?? {})}` } }
}))

vi.mock('@/utils/settingsEvents', () => ({
  notifyScopedSettingsChanged: mocks.notifyScoped
}))

import { environmentStore } from './environment'

function configWithValue(value: string): EnvironmentConfig {
  const config = defaultEnvironmentConfig()
  config.variables = [createEnvVariable({ id: 'var-1', name: 'token', value })]
  return config
}

function dtoFor(user: EnvironmentConfig | null, project: EnvironmentConfig | null): ScopedSettingsDto {
  const effective = project ?? user ?? defaultEnvironmentConfig()
  return {
    user: user as unknown as Record<string, unknown> | null,
    project: project as unknown as Record<string, unknown> | null,
    effective: effective as unknown as Record<string, unknown>,
    defaults: defaultEnvironmentConfig() as unknown as Record<string, unknown>,
    warnings: []
  } as unknown as ScopedSettingsDto
}

beforeEach(() => {
  vi.clearAllMocks()
  environmentStore.scope.value = 'user'
  environmentStore.loaded.value = false
  environmentStore.dto.value = null
  environmentStore.config.value = defaultEnvironmentConfig()
  environmentStore.saving.value = false
  environmentStore.clearing.value = false
})

describe('environmentStore', () => {
  it('loads user draft, tracks dirty, saves and clears project override', async () => {
    const userConfig = configWithValue('abc')
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(userConfig, null))

    await environmentStore.load()
    expect(mocks.getScopedSettings).toHaveBeenCalledWith('environment')
    expect(environmentStore.loaded.value).toBe(true)
    expect(environmentStore.config.value.variables[0].value).toBe('abc')
    expect(environmentStore.dirty.value).toBe(false)
    expect(environmentStore.projectOverride.value).toBe(false)

    environmentStore.config.value.variables[0].value = 'changed'
    expect(environmentStore.dirty.value).toBe(true)

    const saved = configWithValue('changed')
    mocks.saveScopedSettings.mockResolvedValueOnce(dtoFor(saved, null))
    expect(await environmentStore.save()).toBe(true)
    expect(mocks.saveScopedSettings).toHaveBeenCalledWith('environment', 'user', saved)
    expect(environmentStore.dirty.value).toBe(false)
    expect(mocks.notifyScoped).toHaveBeenCalledWith('environment')
    expect(mocks.toastSuccess).toHaveBeenCalled()

    const projectConfig = configWithValue('project-value')
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(saved, projectConfig))
    await environmentStore.setScope('project')
    expect(environmentStore.scope.value).toBe('project')
    expect(mocks.getScopedSettings).toHaveBeenCalledTimes(2)
    expect(environmentStore.projectOverride.value).toBe(true)
    expect(environmentStore.config.value.variables[0].value).toBe('project-value')

    mocks.clearScopedProject.mockResolvedValueOnce(dtoFor(saved, null))
    expect(await environmentStore.clearProject()).toBe(true)
    expect(mocks.clearScopedProject).toHaveBeenCalledWith('environment')
    expect(mocks.notifyScoped).toHaveBeenCalledWith('environment')
    expect(environmentStore.projectOverride.value).toBe(false)
  })

  it('adopts effective values when the selected scope has no level and surfaces warnings', async () => {
    const effective = configWithValue('effective')
    const dto = dtoFor(null, null)
    dto.effective = effective as unknown as Record<string, unknown>
    dto.warnings = ['warn-a', 'warn-b']
    mocks.getScopedSettings.mockResolvedValueOnce(dto)

    await environmentStore.load()
    expect(environmentStore.config.value.variables[0].value).toBe('effective')
    expect(mocks.toastWarning).toHaveBeenCalled()
  })

  it('delegates YAML import/export and script test, adopting imported config', async () => {
    const imported = dtoFor(configWithValue('imported'), null)
    mocks.environmentExportYaml.mockResolvedValueOnce('yaml-text')
    expect(await environmentStore.exportYaml()).toBe('yaml-text')

    mocks.environmentImportYaml.mockResolvedValueOnce({
      importedArgs: 1,
      skippedArgs: 0,
      importedEnvironments: 0,
      skippedEnvironments: 0,
      config: imported
    })
    const outcome = await environmentStore.importYaml('yaml', 'user', null)
    expect(mocks.environmentImportYaml).toHaveBeenCalledWith('yaml', 'user', null)
    expect(outcome.importedArgs).toBe(1)
    expect(environmentStore.config.value.variables[0].value).toBe('imported')
    expect(environmentStore.dirty.value).toBe(false)
    expect(mocks.notifyScoped).toHaveBeenCalledWith('environment')

    const variable = environmentStore.config.value.variables[0]
    mocks.environmentTestScript.mockResolvedValueOnce({ value: 'OK', stderr: '', durationMs: 3 })
    expect(await environmentStore.testScript('func generate', variable)).toEqual({
      value: 'OK',
      stderr: '',
      durationMs: 3
    })
    expect(mocks.environmentTestScript).toHaveBeenCalledWith('func generate', variable)
  })

  it('reports load and save failures through toasts', async () => {
    mocks.getScopedSettings.mockRejectedValueOnce(new Error('boom'))
    await environmentStore.load()
    expect(environmentStore.loaded.value).toBe(false)
    expect(mocks.toastError).toHaveBeenCalled()

    mocks.saveScopedSettings.mockRejectedValueOnce(new Error('nope'))
    expect(await environmentStore.save()).toBe(false)
    expect(mocks.toastError).toHaveBeenCalledTimes(2)
  })
})
