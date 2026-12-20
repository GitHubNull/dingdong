export interface NumberBounds {
  min?: number
  max?: number
  precision?: number
}

export interface NumberInputClassState {
  size: 'small' | 'medium' | 'large'
  variant: 'default' | 'bordered' | 'filled'
  disabled: boolean
  readonly: boolean
  focused: boolean
  controls: boolean
}

/** Format a model value for display, keeping precision when configured. */
export const formatNumericValue = (
  value: number | string | undefined | null,
  precision?: number
): string => {
  if (value === undefined || value === null || value === '') {
    return ''
  }

  const num = Number(value)
  if (isNaN(num)) {
    return ''
  }

  if (precision !== undefined) {
    return num.toFixed(precision)
  }

  return num.toString()
}

/** Parse an input value and apply min/max/precision constraints. */
export const parseNumericValue = (value: string, bounds: NumberBounds): number | undefined => {
  if (value === '' || value === undefined) {
    return undefined
  }

  const num = Number(value)
  if (isNaN(num)) {
    return undefined
  }

  let result = num
  if (bounds.min !== undefined && result < bounds.min) {
    result = bounds.min
  }
  if (bounds.max !== undefined && result > bounds.max) {
    result = bounds.max
  }

  if (bounds.precision !== undefined) {
    result = Number(result.toFixed(bounds.precision))
  }

  return result
}

/**
 * Compute the next display value for a step action.
 * Returns undefined when the step would cross min/max (same guard as the original UI).
 */
export const getSteppedInputValue = (
  rawValue: string,
  delta: number,
  options: NumberBounds & { step: number }
): string | undefined => {
  const currentValue = parseNumericValue(rawValue, options) || 0
  const newValue = currentValue + delta

  if (options.max !== undefined && newValue > options.max) {
    return undefined
  }
  if (options.min !== undefined && newValue < options.min) {
    return undefined
  }

  return formatNumericValue(newValue, options.precision)
}

/** Root class list for the number input wrapper. */
export const buildNumberInputClasses = (state: NumberInputClassState): string[] => {
  const classes = ['g-number-input']

  if (state.size) {
    classes.push(`g-number-input--${state.size}`)
  }

  if (state.variant) {
    classes.push(`g-number-input--${state.variant}`)
  }

  if (state.disabled) {
    classes.push('g-number-input--disabled')
  }

  if (state.readonly) {
    classes.push('g-number-input--readonly')
  }

  if (state.focused) {
    classes.push('g-number-input--focused')
  }

  if (state.controls) {
    classes.push('g-number-input--with-controls')
  }

  return classes
}

/** Class list for the native input element. */
export const buildNumberInputFieldClasses = (controls: boolean, stepOnly = false) => {
  return [
    'g-number-input__input',
    {
      'g-number-input__input--with-controls': controls,
      'g-number-input__input--step-only': stepOnly
    }
  ]
}

/** In step-only mode only stepping keys and focus/navigation keys are allowed. */
export const shouldBlockStepOnlyKey = (event: KeyboardEvent): boolean => {
  const modified = event.ctrlKey || event.metaKey || event.altKey
  const editShortcut = modified && ['v', 'x', 'z', 'y'].includes(event.key.toLowerCase())
  return editShortcut || (!modified && !['Tab', 'Escape', 'Enter'].includes(event.key))
}
