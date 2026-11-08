import { i18n } from '@/i18n'
import type { RequestItem } from '@/services/api'

export interface RequestStats {
  totalRequests: number
  totalResponses: number
  successfulResponses: number
  errorResponses: number
  averageResponseTime: number
  requestRate: number
  statusCodeDistribution: Record<string, number>
  methodDistribution: Record<string, number>
  hostDistribution: Record<string, number>
}

export interface RequestStatsForTimeRange extends RequestStats {
  timeRange: number
  timeRangeLabel: string
}

function createEmptyStats(): RequestStats {
  return {
    totalRequests: 0,
    totalResponses: 0,
    successfulResponses: 0,
    errorResponses: 0,
    averageResponseTime: 0,
    requestRate: 0,
    statusCodeDistribution: {},
    methodDistribution: {},
    hostDistribution: {}
  }
}

/**
 * 计算当前请求列表的汇总统计。
 */
export function computeRequestStats(requests: RequestItem[]): RequestStats {
  if (requests.length === 0) {
    return createEmptyStats()
  }

  // 基础统计
  const totalRequests = requests.length
  const responsesWithStatus = requests.filter(req => req.statusCode !== undefined && req.statusCode !== null)
  const totalResponses = responsesWithStatus.length

  // 成功和错误响应统计
  const successfulResponses = responsesWithStatus.filter(req => {
    const status = req.statusCode || 0
    return status >= 200 && status < 400
  }).length

  const errorResponses = responsesWithStatus.filter(req => {
    const status = req.statusCode || 0
    return status >= 400
  }).length

  // 平均响应时间计算（列表 DTO 用 duration 承载耗时）
  const responseTimes = requests
    .map(req => req.duration ?? req.responseTime ?? 0)
    .filter(time => time > 0)
  const averageResponseTime = responseTimes.length > 0
    ? responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length
    : 0

  // 请求速率计算（过去一分钟的请求数）
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000)
  const recentRequests = requests.filter(req => {
    if (!req.timestamp) return false
    const requestTime = new Date(req.timestamp)
    return requestTime > oneMinuteAgo
  })
  const requestRate = recentRequests.length

  // 状态码分布
  const statusCodeDistribution: Record<string, number> = {}
  responsesWithStatus.forEach(req => {
    const status = req.statusCode?.toString() || 'unknown'
    statusCodeDistribution[status] = (statusCodeDistribution[status] || 0) + 1
  })

  // HTTP方法分布
  const methodDistribution: Record<string, number> = {}
  requests.forEach(req => {
    const method = req.method || 'unknown'
    methodDistribution[method] = (methodDistribution[method] || 0) + 1
  })

  // 主机分布
  const hostDistribution: Record<string, number> = {}
  requests.forEach(req => {
    const host = req.host || 'unknown'
    hostDistribution[host] = (hostDistribution[host] || 0) + 1
  })

  return {
    totalRequests,
    totalResponses,
    successfulResponses,
    errorResponses,
    averageResponseTime,
    requestRate,
    statusCodeDistribution,
    methodDistribution,
    hostDistribution
  }
}

/**
 * 按时间窗口筛选后再统计，并附带窗口描述。
 */
export function computeStatsForTimeRange(requests: RequestItem[], minutes: number = 60): RequestStatsForTimeRange {
  const cutoffTime = new Date(Date.now() - minutes * 60 * 1000)
  const recentRequests = requests.filter(req => {
    if (!req.timestamp) return false
    const requestTime = new Date(req.timestamp)
    return requestTime > cutoffTime
  })

  return {
    ...computeRequestStats(recentRequests),
    timeRange: minutes,
    timeRangeLabel: minutes === 60 ? i18n.global.t('request.stats.timeRangeHour') : i18n.global.t('request.stats.timeRangeMinutes', { minutes })
  }
}

export function filterErrorRequests(requests: RequestItem[]): RequestItem[] {
  return requests.filter(req => {
    const status = req.statusCode || 0
    return status >= 400
  })
}

export function filterSlowRequests(requests: RequestItem[], thresholdMs: number = 5000): RequestItem[] {
  return requests.filter(req => {
    return req.responseTime && req.responseTime > thresholdMs
  })
}
