import { i18n } from '@/i18n'
import type { AttackType, PayloadKind, PayloadSetConfig } from '@/services/api'

import { estimateSetSize } from './payloadGenerators'

export function payloadKindLabel(kind: PayloadKind): string {
  return i18n.global.t(`intruder.kind.${kind}`)
}

export function payloadKindOptions(): Array<{ value: PayloadKind; label: string }> {
  const kinds: PayloadKind[] = [
    'simpleList',
    'numbers',
    'dates',
    'bruteForcer',
    'nullPayloads',
    'caseModification',
    'characterSubstitution'
  ]
  return kinds.map(value => ({ value, label: payloadKindLabel(value) }))
}

export type PayloadPair = [string, string]

export function defaultPayloadConfig(kind: PayloadKind): Record<string, unknown> {
  switch (kind) {
    case 'simpleList':
      return { items: ['test'] }
    case 'numbers':
      return { from: 0, to: 100, step: 1, format: 'decimal' }
    case 'dates':
      return {
        from: '2026-01-01',
        to: '2026-01-31',
        stepAmount: 1,
        stepUnit: 'days',
        format: '%Y-%m-%d'
      }
    case 'bruteForcer':
      return { charset: 'abcdefghijklmnopqrstuvwxyz', minLength: 1, maxLength: 2 }
    case 'nullPayloads':
      return { count: 1 }
    case 'caseModification':
      return { items: ['admin'], mode: 'lower' }
    case 'characterSubstitution':
      return { items: ['password'], pairs: [['a', '4'], ['e', '3']] }
  }
}

export function clampActiveIndex(index: number, setCount: number): number {
  if (setCount <= 0) return 0
  return Math.min(Math.max(index, 0), setCount - 1)
}

export function setPositionText(
  index: number,
  attackType: AttackType,
  positionLabels: string[]
): string {
  const t = i18n.global.t
  if (attackType === 'sniper' || attackType === 'batteringRam') {
    return positionLabels.length
      ? t('intruder.setHelpers.allPositions', { count: positionLabels.length, labels: positionLabels.join('、') })
      : t('intruder.setHelpers.noPositions')
  }
  const label = positionLabels[index]
  return label ? `§${label}§` : t('intruder.setHelpers.noPositionForLabel')
}

export function payloadSetOptions(
  sets: PayloadSetConfig[],
  attackType: AttackType,
  positionLabels: string[]
): Array<{ value: number; label: string }> {
  const t = i18n.global.t
  return sets.map((set, index) => {
    const size = estimateSetSize(set)
    return {
      value: index,
      label: t('intruder.setHelpers.setLabel', {
        index: index + 1,
        position: setPositionText(index, attackType, positionLabels),
        size: size.toLocaleString()
      })
    }
  })
}

export function payloadItems(config: Record<string, unknown>): string[] {
  const value = config.items
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

export function payloadPairs(config: Record<string, unknown>): PayloadPair[] {
  const value = config.pairs
  if (!Array.isArray(value)) return []
  return value
    .filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2)
    .map((pair) => [String(pair[0]), String(pair[1])])
}

export function normalizePayloadItem(value: string): string {
  return value.trim()
}

export function appendPayloadItem(items: string[], value: string): string[] {
  const item = normalizePayloadItem(value)
  return item ? [...items, item] : items
}

export function replacePayloadItem(items: string[], index: number, value: string): string[] {
  const item = normalizePayloadItem(value)
  if (!item || index < 0 || index >= items.length) return items
  const next = items.slice()
  next[index] = item
  return next
}

export function removePayloadItem(items: string[], index: number): string[] {
  if (index < 0 || index >= items.length) return items
  return items.filter((_, current) => current !== index)
}

export function appendPayloadPair(pairs: PayloadPair[], pair: PayloadPair): PayloadPair[] {
  if (pair[0] === '') return pairs
  return [...pairs, pair]
}

export function replacePayloadPair(
  pairs: PayloadPair[],
  index: number,
  pair: PayloadPair
): PayloadPair[] {
  if (pair[0] === '' || index < 0 || index >= pairs.length) return pairs
  const next = pairs.slice()
  next[index] = pair
  return next
}

export function removePayloadPair(pairs: PayloadPair[], index: number): PayloadPair[] {
  if (index < 0 || index >= pairs.length) return pairs
  return pairs.filter((_, current) => current !== index)
}
