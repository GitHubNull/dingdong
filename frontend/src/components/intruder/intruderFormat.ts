import type { IntruderRun, IntruderRunStatus } from '@/stores/intruderRunModel'

export interface IntruderTargetFilterState {
  search: string
  method: string
  host: string
  statusCode: string
}

export function emptyTargetFilter(): IntruderTargetFilterState {
  return { search: '', method: '', host: '', statusCode: '' }
}

export const ATTACK_TYPE_LABELS: Record<string, string> = {
  sniper: 'Sniper',
  batteringRam: 'Battering ram',
  pitchfork: 'Pitchfork',
  clusterBomb: 'Cluster bomb'
}

export function attackTypeLabel(type: string): string {
  return ATTACK_TYPE_LABELS[type] ?? type
}

export const RUN_STATUS_LABELS: Record<IntruderRunStatus, string> = {
  running: '运行中',
  completed: '已完成',
  stopped: '已停止',
  error: '出错'
}

export function runStatusLabel(status: IntruderRunStatus): string {
  return RUN_STATUS_LABELS[status] ?? status
}

export function runStatusClass(status: IntruderRunStatus): string {
  switch (status) {
    case 'running':
      return 'bg-blue-100 text-blue-700'
    case 'completed':
      return 'bg-green-100 text-green-700'
    case 'stopped':
      return 'bg-orange-100 text-orange-700'
    default:
      return 'bg-red-100 text-red-700'
  }
}

export function formatTime(value?: number): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleTimeString('zh-CN', { hour12: false })
}

export function formatDateTime(value?: number): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString('zh-CN', { hour12: false })
}

export function formatElapsed(startedAt: number, finishedAt?: number): string {
  const end = finishedAt ?? Date.now()
  const elapsed = Math.max(0, end - startedAt)
  return elapsed >= 1000 ? `${(elapsed / 1000).toFixed(1)}s` : `${elapsed}ms`
}

export function runDurationLabel(run: IntruderRun): string {
  if (run.status === 'running') {
    return `${run.done.toLocaleString()} / ${run.total.toLocaleString()}`
  }
  return run.finishedAt ? formatElapsed(run.startedAt, run.finishedAt) : '-'
}

export function payloadSummaryLabel(run: IntruderRun): string {
  return run.payloadSummaries.length ? run.payloadSummaries.join(' · ') : '无 payload'
}
