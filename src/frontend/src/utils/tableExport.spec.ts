import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import type { RequestItem } from '../services/api'
import { buildExportFileName, buildTableSheet, buildTableWorkbook, formatExportCell } from './tableExport'
import { resolveExportColumns } from '../components/request-list/config/exportColumns'

const row = {
  id: 1,
  method: 'GET',
  host: 'example.com',
  url: 'https://example.com/a',
  statusCode: 200,
  hasParams: true,
  isModified: false,
  isTLS: true,
  dateTime: '2026-01-02T03:04:05Z',
  note: undefined
} as unknown as RequestItem

describe('resolveExportColumns', () => {
  it('keeps visible columns in user order and drops unknown keys', () => {
    const columns = resolveExportColumns(
      { method: true, url: false, statusCode: true },
      ['statusCode', 'unknownKey', 'method']
    )
    expect(columns.map(column => column.key).slice(0, 4)).toEqual([
      'statusCode',
      'method',
      'dataSequence',
      'host'
    ])
    expect(columns.some(column => column.key === 'url')).toBe(false)
    expect(columns.some(column => column.key === 'unknownKey')).toBe(false)
  })

  it('appends columns missing from the saved order', () => {
    const keys = resolveExportColumns({}, ['url']).map(column => column.key)
    expect(keys[0]).toBe('url')
    expect(keys.length).toBeGreaterThan(1)
  })
})

describe('formatExportCell', () => {
  it('formats booleans, times and empty values', () => {
    expect(formatExportCell('hasParams', row)).toBe('是')
    expect(formatExportCell('isModified', row)).toBe('否')
    expect(formatExportCell('dateTime', row)).toBe('2026-01-02T03:04:05.000Z')
    expect(formatExportCell('note', row)).toBe('')
    expect(formatExportCell('statusCode', row)).toBe(200)
  })
})

describe('buildTableWorkbook', () => {
  it('produces a readable xlsx with the requested sheet name', () => {
    const columns = resolveExportColumns({ method: true, url: true, statusCode: true })
    const sheet = buildTableSheet([row], columns)
    expect(sheet[0]['方法']).toBe('GET')

    const data = buildTableWorkbook([row], columns, '选中行')
    const workbook = XLSX.read(data, { type: 'array' })
    expect(workbook.SheetNames).toEqual(['选中行'])
  })
})

describe('buildExportFileName', () => {
  it('uses a timestamped filename', () => {
    const name = buildExportFileName('page-data', 'xlsx', new Date(2026, 0, 2, 3, 4, 5))
    expect(name).toBe('dingdong-page-data-20260102-030405.xlsx')
  })
})
