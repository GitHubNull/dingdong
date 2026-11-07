import { computed, watch } from 'vue'

import type {
  AttackType,
  IntruderBaseRequest,
  PayloadSetConfig
} from '@/services/api'
import { intruderTargetsStore } from '@/stores/intruderTargets'

import {
  clearMarkers,
  markersFromText,
  parseTemplate,
  positionLabels as labelsFromMarked
} from '@/components/intruder/templateMarkers'
import {
  addMarkAtSelection,
  autoMarkTemplate,
  type AddMarkResult,
  type AutoMarkResult
} from '@/components/intruder/templateEditing'

const DEFAULT_SET: PayloadSetConfig = {
  kind: 'simpleList',
  config: { items: ['test'] },
  processing: []
}

/**
 * 选中目标的派生状态门面：模板/类型/载荷集读写都落到 intruderTargetsStore。
 * 位置模型为「成对 § + 干净模板 raw 字节偏移」，切换目标不丢配置。
 */
export function useIntruderState() {
  const target = intruderTargetsStore.selectedTarget
  const resourcePool = intruderTargetsStore.resourcePool

  const templateText = computed<string>({
    get: () => target.value?.templateText ?? '',
    set: (text) => {
      if (target.value) intruderTargetsStore.setTemplate(target.value.id, text)
    }
  })

  const attackType = computed<AttackType>({
    get: () => target.value?.attackType ?? 'sniper',
    set: (type) => {
      if (target.value) intruderTargetsStore.setAttackType(target.value.id, type)
    }
  })

  const payloadSets = computed<PayloadSetConfig[]>({
    get: () => target.value?.payloadSets ?? [],
    set: (sets) => {
      if (target.value) intruderTargetsStore.setPayloadSets(target.value.id, sets)
    }
  })

  const parsed = computed(() => parseTemplate(templateText.value))
  const positions = computed(() => parsed.value.positions)
  const markers = computed(() => markersFromText(templateText.value))
  const baseRequest = computed<IntruderBaseRequest>(() => parsed.value.request)
  const cleanTemplate = computed(() => parsed.value.cleanText)
  const templateErrors = computed(() => parsed.value.errors)
  const positionLabels = computed(() => labelsFromMarked(templateText.value))

  const multiSet = computed(
    () => attackType.value === 'pitchfork' || attackType.value === 'clusterBomb'
  )
  const setCount = computed(() => (multiSet.value ? Math.max(positions.value.length, 0) : 1))

  watch(
    [() => target.value?.id, attackType, setCount],
    () => {
      const active = target.value
      if (!active) return
      const count = Math.max(setCount.value, 1)
      if (active.payloadSets.length === count) return
      const sets = active.payloadSets.slice(0, count)
      while (sets.length < count) sets.push({ ...DEFAULT_SET })
      intruderTargetsStore.setPayloadSets(active.id, sets)
    },
    { immediate: true }
  )

  function setTemplate(text: string): void {
    templateText.value = text
  }

  function autoMark(): AutoMarkResult {
    if (!target.value) return { text: templateText.value, added: 0 }
    const result = autoMarkTemplate(templateText.value)
    if (result.error) return result
    if (result.text !== templateText.value) templateText.value = result.text
    return result
  }

  function clearMarks(): void {
    if (!target.value) return
    templateText.value = clearMarkers(templateText.value)
  }

  function addMark(selection: { start: number; end: number } | null): AddMarkResult {
    if (!selection || !target.value) return { ok: false, reason: 'empty' }
    const result = addMarkAtSelection(templateText.value, selection.start, selection.end)
    if (result.ok) templateText.value = result.text
    return result
  }

  return {
    attackType,
    templateText,
    payloadSets,
    resourcePool,
    positions,
    markers,
    baseRequest,
    cleanTemplate,
    templateErrors,
    positionLabels,
    setCount,
    multiSet,
    setTemplate,
    autoMark,
    clearMarks,
    addMark
  }
}
