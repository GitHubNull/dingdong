import { computed, ref, type Ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import type { FileFilter, RequestItem } from '@/services/api/apiTypes'
import { buildExportFileName, buildTableWorkbook } from '@/utils/tableExport'
import { captureTablePng } from '@/utils/tableScreenshot'
import { resolveExportColumns } from '../config/exportColumns'
import { useI18n, type ComposerTranslation } from 'vue-i18n'

const xlsxFilters = (t: ComposerTranslation): FileFilter[] => [{ name: t('request.toast.xlsxFilter'), extensions: ['xlsx'] }]
const pngFilters = (t: ComposerTranslation): FileFilter[] => [{ name: t('request.toast.pngFilter'), extensions: ['png'] }]

interface Options {
  pageRows: Ref<RequestItem[]>
  selectedIds: Ref<Set<string>>
  visibleColumns: Ref<Record<string, boolean>>
  columnOrder: Ref<string[]>
  tableRootRef: Ref<HTMLElement | null>
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

export function useRequestListExport(options: Options) {
  const { t } = useI18n()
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
      toast.warning(t('request.toast.exportNoRows'))
      return
    }
    exporting.value = true
    try {
      const columns = resolveExportColumns(options.visibleColumns.value, options.columnOrder.value)
      const data = buildTableWorkbook(rows, columns, onlySelected ? t('request.toast.workbookSelected') : t('request.toast.workbookPage'))
      const path = await ipcApiService.saveBinaryFile(data, {
        defaultPath: buildExportFileName('page-data', 'xlsx'),
        filters: xlsxFilters(t)
      })
      if (!path) return
      toast.success(t('request.toast.exportOk', { count: rows.length, path }))
    } catch (error) {
      toast.error(t('request.toast.exportFail', { msg: messageOf(error) }))
    } finally {
      exporting.value = false
    }
  }

  const capture = async (): Promise<Uint8Array | null> => {
    const root = options.tableRootRef.value
    if (!root) {
      toast.error(t('request.toast.tableNotFound'))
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
        filters: pngFilters(t)
      })
      if (!path) return
      toast.success(t('request.toast.screenshotSaved', { path }))
    } catch (error) {
      toast.error(t('request.toast.screenshotFail', { msg: messageOf(error) }))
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
      toast.success(t('request.toast.screenshotCopied'))
    } catch (error) {
      toast.error(t('request.toast.screenshotCopyFail', { msg: messageOf(error) }))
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
