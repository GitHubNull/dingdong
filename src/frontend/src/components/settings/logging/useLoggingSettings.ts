import { onMounted, reactive, ref } from 'vue'
import { useI18n, type ComposerTranslation } from 'vue-i18n'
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

export function timeFormatPresetOptions(t: ComposerTranslation): Array<{ value: string; label: string }> {
  return [
    { value: '%Y-%m-%d %H:%M:%S.%.5f', label: t('settings.logging.fmtDefault') },
    { value: '%Y-%m-%d %H:%M:%S%.3f', label: t('settings.logging.fmtMillis') },
    { value: '%Y-%m-%d %H:%M:%S', label: t('settings.logging.fmtSeconds') }
  ]
}

export function rotationOptions(t: ComposerTranslation): Array<{ value: LogRotation; label: string }> {
  return [
    { value: 'none', label: t('settings.logging.rotNone') },
    { value: 'daily', label: t('settings.logging.rotDaily') },
    { value: 'hourly', label: t('settings.logging.rotHourly') }
  ]
}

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
  const { t } = useI18n()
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
      toast.error(t('settings.logErr.loadFailed', { msg: messageOf(error) }))
    } finally {
      loading.value = false
    }
  }

  function validate(): string | null {
    if (form.fileEnabled) {
      if (!form.fileDir.trim()) return t('settings.logErr.needDir')
      if (!/^(\/|[A-Za-z]:[\\/])/.test(form.fileDir.trim())) {
        return t('settings.logErr.absDir')
      }
    }
    if (!form.filePrefix.trim() || /[\\/]/.test(form.filePrefix)) {
      return t('settings.logErr.prefixInvalid')
    }
    if (!form.fileDateFormat.trim()) return t('settings.logErr.dateFormatEmpty')
    if (!form.timeFormat.trim()) return t('settings.logErr.timeFormatEmpty')
    if (!(form.dbLimit >= MIN_DB_LIMIT && form.dbLimit <= MAX_DB_LIMIT)) {
      return t('settings.logErr.dbLimitRange', { min: MIN_DB_LIMIT.toLocaleString(), max: MAX_DB_LIMIT.toLocaleString() })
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
      toast.success(t('settings.logErr.saved'))
      return true
    } catch (cause) {
      toast.error(t('settings.logErr.saveFailed', { msg: messageOf(cause) }))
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
