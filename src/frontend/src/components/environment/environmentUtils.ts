import {
  autoUpdateNeedsLength,
  MAX_DESCRIPTION_LEN,
  MAX_RANDOM_LENGTH,
  validateVariableName,
  type EnvVariable
} from '@/services/api/environmentTypes'

export interface EnvVariableValidation {
  name: 'required' | 'invalid' | 'duplicate' | 'tooLong' | null
  value: 'decimal' | null
  defaultValue: 'decimal' | null
  length: 'range' | null
  script: 'required' | null
  description: 'tooLong' | null
}

const DECIMAL_PATTERN = /^[+-]?(\d+(\.\d+)?|\.\d+)$/

export function isDecimalText(text: string): boolean {
  return DECIMAL_PATTERN.test(text.trim())
}

/** 大小写不敏感匹配变量名、当前值、默认值与描述。 */
export function filterEnvironmentVariables(variables: EnvVariable[], query: string): EnvVariable[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return variables
  return variables.filter((variable) =>
    [variable.name, variable.value, variable.defaultValue, variable.description].some((field) =>
      field.toLowerCase().includes(needle)
    )
  )
}

export function moveEnvironmentVariable(
  variables: EnvVariable[],
  id: string,
  delta: -1 | 1
): boolean {
  const index = variables.findIndex((item) => item.id === id)
  const target = index + delta
  if (index < 0 || target < 0 || target >= variables.length) return false
  const [item] = variables.splice(index, 1)
  variables.splice(target, 0, item)
  return true
}

export function validateEnvVariableDraft(
  draft: EnvVariable,
  existingNames: string[],
  originalName?: string
): EnvVariableValidation {
  const nameError = validateVariableName(draft.name, existingNames, originalName)
  const validation: EnvVariableValidation = {
    name: nameError === 'required' || nameError === 'invalid' || nameError === 'duplicate' || nameError === 'tooLong'
      ? nameError
      : null,
    value: null,
    defaultValue: null,
    length: null,
    script: null,
    description: null
  }
  if (
    autoUpdateNeedsLength(draft.autoUpdateType) &&
    (!Number.isInteger(draft.length) || draft.length < 1 || draft.length > MAX_RANDOM_LENGTH)
  ) {
    validation.length = 'range'
  }
  if (draft.autoUpdateType === 'incrementNumber') {
    if (draft.value.trim() !== '' && !isDecimalText(draft.value)) validation.value = 'decimal'
    if (draft.defaultValue.trim() !== '' && !isDecimalText(draft.defaultValue)) {
      validation.defaultValue = 'decimal'
    }
  }
  if (draft.autoUpdateType === 'goScript' && draft.script.trim() === '') {
    validation.script = 'required'
  }
  if (draft.description.length > MAX_DESCRIPTION_LEN) validation.description = 'tooLong'
  return validation
}

export function hasValidationErrors(validation: EnvVariableValidation): boolean {
  return Object.values(validation).some((code) => code !== null)
}

export const DEFAULT_GO_SCRIPT = `func generate(v *EnvVar) (string, error) {
    return strings.ToUpper(v.Value), nil
}
`
