import { onMounted, reactive, ref } from 'vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api/ipcApiService'
import { DEFAULT_LOG_SETTINGS, type LogRotation } from '@/services/api/logTypes'

const MIN_DB_LIMIT = 1_000
const MAX_DB_LIMIT = 10_000_000

export interface LoggingSettingsForm {
  fileEnabled: boolean
  fileDir: string
  filePrefix: string
  fileDateFormat: string
  fileRotation: LogRotation
  timeFormat: string
  dbLimit: number
}

export const TIME_FORMAT_PRESETS: Array<{ value: string; label: string }> = [
  { value: '%Y-%m-%d %H:%M:%S.%.5f', label: '默认（2026-11-02 08:30:00.12345）' },
  { value: '%Y-%m-%d %H:%M:%S%.3f', label: '毫秒（2026-11-02 08:30:00.123）' },
  { value: '%Y-%m-%d %H:%M:%S', label: '秒（2026-11-02 08:30:00）' }
]

export const ROTATION_OPTIONS: Array<{ value: LogRotation; label: string }> = [
  { value: 'none', label: '不滚动（单文件追加）' },
  { value: 'daily', label: '按天滚动' },
  { value: 'hourly', label: '按小时滚动' }
]

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const SAMPLE_DATE = new Date(2026, 10, 2, 8, 30, 0, 123)

export function sampleTimeFormat(fmt: string): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return fmt
    .replace('%.5f', '12300')
    .replace('%.3f', '123')
    .replace('%Y', '2026')
    .replace('%m', '11')
    .replace('%d', '02')
    .replace('%H', pad(SAMPLE_DATE.getHours()))
    .replace('%M', pad(SAMPLE_DATE.getMinutes()))
    .replace('%S', pad(SAMPLE_DATE.getSeconds()))
}

export function useLoggingSettings() {
  const loading = ref(false)
  const saving = ref(false)
  const loaded = ref(false)
  const form = reactive<LoggingSettingsForm>({ ...DEFAULT_LOG_SETTINGS })

  async function load(): Promise<void> {
    loading.value = true
    try {
      const settings = await ipcApiService.getLogSettings()
      Object.assign(form, settings)
      loaded.value = true
    } catch (error) {
      toast.error(`加载日志配置失败：${messageOf(error)}`)
    } finally {
      loading.value = false
    }
  }

  function validate(): string | null {
    if (form.fileEnabled) {
      if (!form.fileDir.trim()) return '启用文件日志时必须指定日志目录'
      if (!/^(\/|[A-Za-z]:[\\/])/.test(form.fileDir.trim())) {
        return '日志目录必须是绝对路径（如 /var/log/dingdong）'
      }
    }
    if (!form.filePrefix.trim() || /[\\/]/.test(form.filePrefix)) {
      return '日志文件名前缀不能为空且不能包含路径分隔符'
    }
    if (!form.fileDateFormat.trim()) return '文件名日期格式不能为空'
    if (!form.timeFormat.trim()) return '日志时间格式不能为空'
    if (!(form.dbLimit >= MIN_DB_LIMIT && form.dbLimit <= MAX_DB_LIMIT)) {
      return `数据库日志条数上限必须在 ${MIN_DB_LIMIT.toLocaleString()}-${MAX_DB_LIMIT.toLocaleString()} 之间`
    }
    return null
  }

  async function save(): Promise<boolean> {
    const error = validate()
    if (error) {
      toast.warning(error)
      return false
    }
    saving.value = true
    try {
      const saved = await ipcApiService.saveLogSettings({ ...form })
      Object.assign(form, saved)
      toast.success('日志配置已保存')
      return true
    } catch (cause) {
      toast.error(`保存日志配置失败：${messageOf(cause)}`)
      return false
    } finally {
      saving.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return {
    loading,
    saving,
    loaded,
    form,
    load,
    save,
    validate
  }
}
