import { ref } from 'vue'
import { toast } from '@/composables/useToast'
import type { LogEntry } from '@/services/api/logTypes'
import { ipcApiService } from '@/services/api/ipcApiService'
import { logsStore } from '@/stores/logs'

const EXPORT_PAGE_LIMIT = 5000
const EXPORT_MAX_ROWS = 50_000

export type LogExportFormat = 'log' | 'csv'

export function toLogLine(entry: LogEntry): string {
  return `${entry.time} ${entry.level.padEnd(5)} [${entry.target}] ${entry.message}`
}

export function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function logsToCsv(rows: LogEntry[]): string {
  const header = 'id,ts_ms,time,level,target,message'
  const lines = rows.map((entry) =>
    [
      entry.id,
      entry.tsMs,
      csvEscape(entry.time),
      entry.level,
      csvEscape(entry.target),
      csvEscape(entry.message)
    ].join(',')
  )
  return `${[header, ...lines].join('\r\n')}\r\n`
}

export function logsToText(rows: LogEntry[]): string {
  return `${rows.map(toLogLine).join('\n')}\n`
}

function exportFileName(format: LogExportFormat): string {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `dingdong-logs-${stamp}.${format}`
}

export function useLogExport() {
  const exporting = ref(false)

  async function collectRows(): Promise<LogEntry[]> {
    const rows: LogEntry[] = []
    let afterId = 0
    for (let guard = 0; guard < EXPORT_MAX_ROWS / EXPORT_PAGE_LIMIT + 2; guard++) {
      const page = await ipcApiService.getLogs({
        ...logsStore.buildFilterParams(),
        afterId,
        limit: EXPORT_PAGE_LIMIT
      })
      rows.push(...page.logs)
      if (!page.hasMore || page.logs.length === 0) break
      afterId = page.lastId
      if (rows.length >= EXPORT_MAX_ROWS) break
    }
    return rows.slice(0, EXPORT_MAX_ROWS)
  }

  async function exportLogs(format: LogExportFormat): Promise<void> {
    if (exporting.value) return
    exporting.value = true
    try {
      const rows = await collectRows()
      if (!rows.length) {
        toast.warning('当前过滤条件下没有可导出的日志')
        return
      }
      const content = format === 'csv' ? logsToCsv(rows) : logsToText(rows)
      const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(content), {
        defaultPath: exportFileName(format),
        filters: [{ name: format === 'csv' ? 'CSV' : 'Log', extensions: [format] }]
      })
      if (path) toast.success(`已导出 ${rows.length} 条日志到 ${path}`)
    } catch (error) {
      toast.error(`导出失败：${error instanceof Error ? error.message : String(error)}`)
    } finally {
      exporting.value = false
    }
  }

  return { exporting, exportLogs }
}
