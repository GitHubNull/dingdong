import type { ExportColumn } from '../../../utils/tableExport'
import { REQUEST_COLUMNS } from './columnDefinitions'

export function resolveExportColumns(
  visibleColumns: Record<string, boolean>,
  columnOrder?: string[]
): ExportColumn[] {
  const defaultOrder = REQUEST_COLUMNS.map(column => column.key)
  const order = columnOrder?.length
    ? [...columnOrder, ...defaultOrder.filter(key => !columnOrder.includes(key))]
    : defaultOrder
  const labelMap = new Map(REQUEST_COLUMNS.map(column => [column.key, column.label]))

  return order
    .filter(key => labelMap.has(key))
    .filter(key => visibleColumns?.[key] !== false)
    .map(key => ({ key, label: labelMap.get(key) as string }))
}
