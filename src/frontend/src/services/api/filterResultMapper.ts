import type { FilterResult } from './apiTypes'

export function mapFilterResult(result: any): FilterResult {
  return {
    operationId: String(result?.operationId ?? result?.operation_id ?? ''),
    matchedIds: (result?.matchedIds ?? result?.matched_ids ?? []).map(String),
    failedIds: (result?.failedIds ?? result?.failed_ids ?? []).map(String),
    warnings: Array.isArray(result?.warnings) ? result.warnings.map(String) : [],
    scopeRevision: Number(result?.scopeRevision ?? result?.scope_revision ?? 0),
    stats: {
      total: Number(result?.stats?.total ?? 0),
      matched: Number(result?.stats?.matched ?? 0),
      failed: Number(result?.stats?.failed ?? 0),
      durationMs: Number(result?.stats?.durationMs ?? result?.stats?.duration_ms ?? 0)
    }
  }
}
