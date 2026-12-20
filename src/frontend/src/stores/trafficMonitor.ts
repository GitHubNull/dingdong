/**
 * 状态栏流量心电图运行时单例：权威源为后端 config/ui.yaml 的 trafficMonitor 字段。
 * 事件在进程内仅订阅一次，关闭开关时只做布尔短路；采样与动画由面板组件按需启停。
 */

import { ref } from 'vue'
import type { TrafficMonitorSettings } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

export const TRAFFIC_MONITOR_MIN_INTERVAL_MS = 1500
export const TRAFFIC_MONITOR_MAX_INTERVAL_MS = 15000
export const TRAFFIC_MONITOR_DEFAULT_INTERVAL_MS = 5000

export type TrafficDirection = 'sent' | 'received'

export interface TrafficWindowSample {
  sentCount: number
  sentBytes: number
  receivedCount: number
  receivedBytes: number
}

export const trafficMonitorEnabled = ref(true)
export const trafficMonitorIntervalMs = ref(TRAFFIC_MONITOR_DEFAULT_INTERVAL_MS)

export function normalizeTrafficMonitorInterval(value: unknown): number {
  const numeric = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof numeric !== 'number' || !Number.isFinite(numeric)) {
    return TRAFFIC_MONITOR_DEFAULT_INTERVAL_MS
  }
  return Math.min(
    TRAFFIC_MONITOR_MAX_INTERVAL_MS,
    Math.max(TRAFFIC_MONITOR_MIN_INTERVAL_MS, Math.round(numeric))
  )
}

/** 应用开关与采样间隔到运行时（不持久化；缺省/异常值回退默认开启与 5000ms）。 */
export function applyTrafficMonitor(settings?: Partial<TrafficMonitorSettings> | null): void {
  trafficMonitorEnabled.value = settings?.enabled !== false
  trafficMonitorIntervalMs.value = normalizeTrafficMonitorInterval(settings?.intervalMs)
}

let sentCount = 0
let sentBytes = 0
let receivedCount = 0
let receivedBytes = 0

export function recordTraffic(direction: TrafficDirection, bytes = 0): void {
  if (!trafficMonitorEnabled.value) return
  const size = Number.isFinite(bytes) && bytes > 0 ? Math.floor(bytes) : 0
  if (direction === 'sent') {
    sentCount += 1
    sentBytes += size
  } else {
    receivedCount += 1
    receivedBytes += size
  }
}

/** 读取当前采样窗口增量并清零，供下一次周期采样使用。 */
export function sampleTrafficWindow(): TrafficWindowSample {
  const sample = { sentCount, sentBytes, receivedCount, receivedBytes }
  sentCount = 0
  sentBytes = 0
  receivedCount = 0
  receivedBytes = 0
  return sample
}

function bodySize(payload: any): number {
  const body = payload?.body ?? payload?.request?.body
  return typeof body === 'string' ? body.length : 0
}

let subscribed = false

export function ensureTrafficMonitorSubscription(): void {
  if (subscribed) return
  subscribed = true

  ipcApiService.onRequestCaptured((payload) => {
    if (!trafficMonitorEnabled.value) return
    recordTraffic('sent', Number(payload?.size ?? payload?.request_length ?? 0) || bodySize(payload))
  })
  ipcApiService.onResponseCaptured((payload) => {
    if (!trafficMonitorEnabled.value) return
    recordTraffic('received', Number(payload?.size ?? 0) || bodySize(payload))
  })
  ipcApiService.onWebsocketFrameCaptured((payload) => {
    if (!trafficMonitorEnabled.value) return
    const direction = payload?.direction === 'c2s' || payload?.direction === 'outgoing'
      ? 'sent'
      : 'received'
    recordTraffic(direction, Number(payload?.size ?? 0))
  })
}
