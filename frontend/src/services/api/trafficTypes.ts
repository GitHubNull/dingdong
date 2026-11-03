import type { RequestItem } from './apiTypes'
import { convertToRequestItem } from './requestItemMapper'

export type TrafficSource = '' | 'proxy' | 'replay' | 'plugin'

export const TRAFFIC_CONFIG_VERSION = 1

export interface CaptureFilter {
  source: TrafficSource
  /** 来源为 plugin 时的插件名称精确匹配（留空匹配全部插件流量） */
  pluginName: string
  methods: string[]
  hostInclude: string
  hostExclude: string
  pathInclude: string
  pathExclude: string
  extensions: string[]
  onlyWithParams: boolean
  requestBodyContains: string
  statusExpression: string
  mimeInclude: string
  responseBodyContains: string
  onlyWithResponse: boolean
}

export interface TrafficConfig {
  version: number
  recording: boolean
  filter: CaptureFilter
}

export interface TrafficPage {
  items: RequestItem[]
  total: number
  hasMore: boolean
}

export function defaultCaptureFilter(): CaptureFilter {
  return {
    source: '',
    pluginName: '',
    methods: [],
    hostInclude: '',
    hostExclude: '',
    pathInclude: '',
    pathExclude: '',
    extensions: [],
    onlyWithParams: false,
    requestBodyContains: '',
    statusExpression: '',
    mimeInclude: '',
    responseBodyContains: '',
    onlyWithResponse: false
  }
}

export function defaultTrafficConfig(): TrafficConfig {
  return { version: TRAFFIC_CONFIG_VERSION, recording: true, filter: defaultCaptureFilter() }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function flag(value: unknown): boolean {
  return value === true
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

export function normalizeCaptureFilter(raw: any): CaptureFilter {
  const fallback = defaultCaptureFilter()
  const source = raw?.source === 'websocket' ? 'proxy' : raw?.source
  return {
    source:
      source === 'proxy' || source === 'replay' || source === 'plugin' ? source : fallback.source,
    pluginName: text(raw?.pluginName).trim(),
    methods: stringList(raw?.methods).map((method) => method.toUpperCase()),
    hostInclude: text(raw?.hostInclude),
    hostExclude: text(raw?.hostExclude),
    pathInclude: text(raw?.pathInclude),
    pathExclude: text(raw?.pathExclude),
    extensions: stringList(raw?.extensions),
    onlyWithParams: flag(raw?.onlyWithParams),
    requestBodyContains: text(raw?.requestBodyContains),
    statusExpression: text(raw?.statusExpression),
    mimeInclude: text(raw?.mimeInclude),
    responseBodyContains: text(raw?.responseBodyContains),
    onlyWithResponse: flag(raw?.onlyWithResponse)
  }
}

export function normalizeTrafficConfig(raw: any): TrafficConfig {
  const version = Number(raw?.version)
  return {
    version: Number.isFinite(version) && version > 0 ? version : TRAFFIC_CONFIG_VERSION,
    recording: raw?.recording !== false,
    filter: normalizeCaptureFilter(raw?.filter)
  }
}

export function mapTrafficPage(raw: any): TrafficPage {
  const items = Array.isArray(raw?.items) ? raw.items.map(convertToRequestItem) : []
  const total = Number(raw?.total)
  return {
    items,
    total: Number.isFinite(total) ? total : items.length,
    hasMore: Boolean(raw?.hasMore)
  }
}

export function mapTrafficEntry(raw: any): RequestItem | null {
  if (!raw?.id) return null
  return convertToRequestItem(raw)
}
