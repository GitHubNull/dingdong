import * as XLSX from 'xlsx'
import type { RequestItem } from '../services/api'
import { i18n } from '@/i18n'

export interface ExportColumn {
  key: string
  label: string
}

const YES_NO_KEYS = new Set(['hasParams', 'isModified', 'isTLS'])
const TIME_KEYS = new Set(['dateTime', 'startTime', 'endTime'])

export function formatExportCell(key: string, record: RequestItem): string | number {
  const raw = (record as unknown as Record<string, unknown>)[key]
  if (raw === null || raw === undefined) return ''
  if (YES_NO_KEYS.has(key)) return raw ? i18n.global.t('common.yes') : i18n.global.t('common.no')
  if (TIME_KEYS.has(key)) {
    const date = raw instanceof Date ? raw : new Date(raw as string)
    return Number.isNaN(date.getTime()) ? String(raw) : date.toISOString()
  }
  if (typeof raw === 'number' || typeof raw === 'string') return raw
  if (typeof raw === 'boolean') return raw ? i18n.global.t('common.yes') : i18n.global.t('common.no')
  return String(raw)
}

export function buildTableSheet(
  rows: RequestItem[],
  columns: ExportColumn[]
): Record<string, string | number>[] {
  return rows.map(record => {
    const row: Record<string, string | number> = {}
    for (const column of columns) {
      row[column.label] = formatExportCell(column.key, record)
    }
    return row
  })
}

export function buildTableWorkbook(
  rows: RequestItem[],
  columns: ExportColumn[],
  sheetName = i18n.global.t('request.toast.workbookPage')
): Uint8Array {
  const sheet = XLSX.utils.json_to_sheet(buildTableSheet(rows, columns))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName)
  const output = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
  return new Uint8Array(output)
}

export function buildExportFileName(prefix: string, extension: string, now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `dingdong-${prefix}-${date}-${time}.${extension}`
}
