import { computed, ref, type Ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter, RequestItem } from '@/services/api/apiTypes'
import { buildExportFileName, buildTableWorkbook } from '@/utils/tableExport'
import { captureTablePng } from '@/utils/tableScreenshot'
import { resolveExportColumns } from '../config/exportColumns'

const XLSX_FILTERS: FileFilter[] = [{ name: 'Excel 工作簿', extensions: ['xlsx'] }]
const PNG_FILTERS: FileFilter[] = [{ name: 'PNG 图片', extensions: ['png'] }]

interface Options {
  pageRows: Ref<RequestItem[]>
  selectedIds: Ref<Set<string>>
  visibleColumns: Ref<Record<string, boolean>>
  columnOrder: Ref<string[]>
  tableRootRef: Ref<HTMLElement | null>
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useRequestListExport(options: Options) {
  const exporting = ref(false)
  const capturing = ref(false)

  const selectedOnPage = computed(() =>
    options.pageRows.value.filter(row => options.selectedIds.value.has(String(row.id)))
  )

  const selectedOnPageCount = computed(() => selectedOnPage.value.length)

  const exportCurrentPage = async (onlySelected: boolean) => {
    if (exporting.value) return
    const rows = onlySelected ? selectedOnPage.value : options.pageRows.value
    if (!rows.length) {
      toast.warning('当前页没有可导出的行')
      return
    }
    exporting.value = true
    try {
      const columns = resolveExportColumns(options.visibleColumns.value, options.columnOrder.value)
      const data = buildTableWorkbook(rows, columns, onlySelected ? '选中行' : '当前页')
      const path = await ipcApiService.saveBinaryFile(data, {
        defaultPath: buildExportFileName('page-data', 'xlsx'),
        filters: XLSX_FILTERS
      })
      if (!path) return
      toast.success(`已导出 ${rows.length} 行到 ${path}`)
    } catch (error) {
      toast.error(`导出失败：${messageOf(error)}`)
    } finally {
      exporting.value = false
    }
  }

  const capture = async (): Promise<Uint8Array | null> => {
    const root = options.tableRootRef.value
    if (!root) {
      toast.error('未找到表格区域')
      return null
    }
    return captureTablePng(root)
  }

  const saveScreenshot = async () => {
    if (capturing.value) return
    capturing.value = true
    try {
      const png = await capture()
      if (!png) return
      const path = await ipcApiService.saveBinaryFile(png, {
        defaultPath: buildExportFileName('table', 'png'),
        filters: PNG_FILTERS
      })
      if (!path) return
      toast.success(`截图已保存到 ${path}`)
    } catch (error) {
      toast.error(`截图失败：${messageOf(error)}`)
    } finally {
      capturing.value = false
    }
  }

  const copyScreenshot = async () => {
    if (capturing.value) return
    capturing.value = true
    try {
      const png = await capture()
      if (!png) return
      await ipcApiService.copyImageToClipboard(png)
      toast.success('截图已复制到剪贴板')
    } catch (error) {
      toast.error(`复制截图失败：${messageOf(error)}`)
    } finally {
      capturing.value = false
    }
  }

  return {
    exporting,
    capturing,
    selectedOnPageCount,
    exportCurrentPage,
    saveScreenshot,
    copyScreenshot
  }
}
