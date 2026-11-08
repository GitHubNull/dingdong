import type { ExportColumn } from '../../../utils/tableExport'
import { getLocalizedRequestColumns } from './columnDefinitions'

export function resolveExportColumns(
  visibleColumns: Record<string, boolean>,
  columnOrder?: string[]
): ExportColumn[] {
  const localizedColumns = getLocalizedRequestColumns()
  const defaultOrder = localizedColumns.map(column => column.key)
  const order = columnOrder?.length
    ? [...columnOrder, ...defaultOrder.filter(key => !columnOrder.includes(key))]
    : defaultOrder
  const labelMap = new Map(localizedColumns.map(column => [column.key, column.label]))

  return order
    .filter(key => labelMap.has(key))
    .filter(key => visibleColumns?.[key] !== false)
    .map(key => ({ key, label: labelMap.get(key) as string }))
}
