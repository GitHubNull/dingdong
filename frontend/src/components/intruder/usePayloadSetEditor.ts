import { computed, ref, watch } from 'vue'

import type {
  AttackType,
  PayloadKind,
  PayloadSetConfig,
  ProcessingRule
} from '@/services/api'

import {
  clampActiveIndex,
  defaultPayloadConfig,
  payloadItems,
  payloadPairs,
  setPositionText,
  type PayloadPair
} from './payloadSetHelpers'

interface PayloadSetEditorOptions {
  getSets: () => PayloadSetConfig[]
  getSetCount: () => number
  getAttackType: () => AttackType
  getPositionLabels: () => string[]
  onChange: (sets: PayloadSetConfig[]) => void
}

/** 配置目标选择 + payload 集不可变更新；索引随集数收缩自动收敛。 */
export function usePayloadSetEditor(options: PayloadSetEditorOptions) {
  const activeIndex = ref(0)

  watch(
    () => options.getSetCount(),
    (count) => {
      activeIndex.value = clampActiveIndex(activeIndex.value, count)
    }
  )

  watch(
    () => options.getSets(),
    () => {
      activeIndex.value = clampActiveIndex(activeIndex.value, options.getSetCount())
    }
  )

  const currentSet = computed(() => options.getSets()[activeIndex.value] ?? null)
  const items = computed<string[]>(() =>
    currentSet.value ? payloadItems(currentSet.value.config) : []
  )
  const pairs = computed<PayloadPair[]>(() =>
    currentSet.value ? payloadPairs(currentSet.value.config) : []
  )
  const positionLabel = computed(() =>
    setPositionText(activeIndex.value, options.getAttackType(), options.getPositionLabels())
  )

  function replaceSet(index: number, set: PayloadSetConfig): void {
    const next = options.getSets().slice()
    next[index] = set
    options.onChange(next)
  }

  function patchConfig(patch: Record<string, unknown>): void {
    const set = currentSet.value
    if (!set) return
    replaceSet(activeIndex.value, { ...set, config: { ...set.config, ...patch } })
  }

  function setKind(kind: PayloadKind): void {
    const set = currentSet.value
    if (!set) return
    replaceSet(activeIndex.value, { ...set, kind, config: defaultPayloadConfig(kind) })
  }

  function setItems(next: string[]): void {
    patchConfig({ items: next })
  }

  function setPairs(next: PayloadPair[]): void {
    patchConfig({ pairs: next })
  }

  function setProcessing(processing: ProcessingRule[]): void {
    const set = currentSet.value
    if (!set) return
    replaceSet(activeIndex.value, { ...set, processing })
  }

  function setUrlEncodeChars(chars: string | undefined): void {
    const set = currentSet.value
    if (!set) return
    replaceSet(activeIndex.value, { ...set, urlEncodeChars: chars })
  }

  return {
    activeIndex,
    currentSet,
    items,
    pairs,
    positionLabel,
    replaceSet,
    patchConfig,
    setKind,
    setItems,
    setPairs,
    setProcessing,
    setUrlEncodeChars
  }
}
