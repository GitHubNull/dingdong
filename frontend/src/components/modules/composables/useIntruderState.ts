import { computed, ref, watch } from 'vue'

import type {
  AttackType,
  IntruderBaseRequest,
  IntruderPosition,
  PayloadSetConfig,
  ResourcePool
} from '@/services/api'

import {
  autoPositions,
  markersFromText,
  parseTemplate,
  positionFromSelection,
  renderTemplate
} from '@/components/intruder/templateMarkers'

const STORAGE_KEY = 'dingdong_intruder_state_v2'
const LEGACY_STORAGE_KEY = 'dingdong_intruder_state'

interface PersistedState {
  attackType: AttackType
  templateText: string
  payloadSets: PayloadSetConfig[]
  resourcePool: ResourcePool
}

const DEFAULT_SET: PayloadSetConfig = {
  kind: 'simpleList',
  config: { items: ['test'] },
  processing: []
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Partial<PersistedState>) : {}
  } catch {
    return {}
  }
}

const persisted = loadPersisted()

const attackType = ref<AttackType>(persisted.attackType ?? 'sniper')
const templateText = ref<string>(
  persisted.templateText ??
    renderTemplate(
      {
        method: 'GET',
        url: 'https://target.example/?q=test',
        headers: { 'User-Agent': 'Dingdong-Intruder/1.0' },
        body: ''
      },
      []
    ).text
)
const payloadSets = ref<PayloadSetConfig[]>(persisted.payloadSets ?? [DEFAULT_SET])
const resourcePool = ref<ResourcePool>(
  persisted.resourcePool ?? { concurrency: 4, delayMs: 0, delayMode: 'fixed' }
)

const parsed = computed(() => parseTemplate(templateText.value))
const positions = computed<IntruderPosition[]>(() => parsed.value.positions)
const markers = computed(() => markersFromText(templateText.value))
const baseRequest = computed<IntruderBaseRequest>(() => parsed.value.request)

const multiSet = computed(
  () => attackType.value === 'pitchfork' || attackType.value === 'clusterBomb'
)
const setCount = computed(() => (multiSet.value ? Math.max(positions.value.length, 0) : 1))

watch(
  [attackType, templateText, payloadSets, resourcePool],
  () => {
    const state: PersistedState = {
      attackType: attackType.value,
      templateText: templateText.value,
      payloadSets: payloadSets.value,
      resourcePool: resourcePool.value
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // 存储满时忽略持久化失败
    }
  },
  { deep: true }
)

watch(setCount, (count) => {
  const sets = payloadSets.value.slice(0, Math.max(count, 1))
  while (sets.length < Math.max(count, 1)) sets.push({ ...DEFAULT_SET })
  payloadSets.value = sets
})

function setRequest(request: IntruderBaseRequest): void {
  const positions = autoPositions(request)
  templateText.value = renderTemplate(request, positions).text
}

function setTemplate(text: string): void {
  templateText.value = text
}

function autoMark(): void {
  templateText.value = renderTemplate(baseRequest.value, autoPositions(baseRequest.value)).text
}

function clearMarks(): void {
  templateText.value = renderTemplate(baseRequest.value, []).text
}

function addMark(selection: { start: number; end: number } | null): boolean {
  if (!selection) return false
  const position = positionFromSelection(templateText.value, selection.start, selection.end)
  if (!position) return false
  templateText.value = renderTemplate(baseRequest.value, [...positions.value, position]).text
  return true
}

export function useIntruderState() {
  return {
    attackType,
    templateText,
    payloadSets,
    resourcePool,
    positions,
    markers,
    baseRequest,
    setCount,
    multiSet,
    setRequest,
    setTemplate,
    autoMark,
    clearMarks,
    addMark
  }
}
