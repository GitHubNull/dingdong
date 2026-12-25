/**
 * 用户界面设置（config/ui.yaml）的页面共用逻辑：语言与报文等宽字体整份读写，
 * 保存成功后立即应用到运行时（locale 切换与 codeFont store）。
 */

import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import { setLocale } from '@/i18n'
import type { UiSettings } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { applyLoadedCodeFont } from '@/stores/codeFont'
import { sanitizeCodeFont } from '@/stores/codeFontModel'
import { setSessionEntryVisible, setAuthzEntryVisible,
  setPipelineEntryVisible } from '@/stores/moduleVisibility'
import { applyDatetimeSettings } from '@/stores/datetimeFormat'
import { applyNativeContextMenu } from '@/stores/nativeContextMenu'
import { repeaterEntry } from '@/stores/repeaterEntry'
import { startupAnimationStore } from '@/stores/startupAnimation'
import { startupSoundStore } from '@/stores/startupSound'
import {
  applyMethodHighlight,
  applyStatusCodeHighlight,
  applySyntaxHighlight
} from '@/stores/syntaxHighlight'
import { applyTheme, theme } from '@/stores/theme'
import { applyToolbarAlignment, toolbarAlignment } from '@/stores/toolbarAlignment'
import { applyTrafficMonitor } from '@/stores/trafficMonitor'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useUiSettings() {
  const { t } = useI18n()
  const settings = ref<UiSettings>({
    version: 5,
    language: 'zh-CN',
    codeFont: sanitizeCodeFont(null),
    showSessionEntry: true,
    showAuthzEntry: false,
    showPipelineEntry: false,
    repeaterAutoJump: false,
    onboardingCompleted: false,
    startupSound: { enabled: false, preset: 'moyeBell' },
    startupAnimation: { enabled: true, style: 'modern' },
    theme: 'light',
    toolbarAlignment: 'center',
    syntaxHighlight: true,
    methodHighlight: true,
    statusCodeHighlight: true,
    trafficMonitor: { enabled: true, intervalMs: 5000 },
    nativeContextMenu: false,
    datetime: { mode: 'auto', pattern: 'YYYY-MM-DD HH:mm:ss' }
  })
  const loading = ref(true)
  const saving = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      settings.value = await ipcApiService.getUiSettings()
      startupAnimationStore.configure(settings.value.startupAnimation)
      startupSoundStore.configure(settings.value.startupSound)
    } catch (cause) {
      toast.error(t('settings.page.loadFailed', { message: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  async function save(
    patch: Partial<Pick<UiSettings, 'language' | 'codeFont' | 'showSessionEntry' | 'showAuthzEntry' | 'showPipelineEntry' | 'repeaterAutoJump' | 'startupSound' | 'startupAnimation' | 'theme' | 'toolbarAlignment' | 'syntaxHighlight' | 'methodHighlight' | 'statusCodeHighlight' | 'trafficMonitor' | 'nativeContextMenu' | 'datetime'>>
  ): Promise<boolean> {
    if (saving.value) return false
    saving.value = true
    try {
      const next: UiSettings = {
        ...settings.value,
        // 顶栏主题切换/底栏拖拽可能已更新运行时单例，未显式 patch 时以运行时值为准，
        // 避免页面加载的旧快照把这两项回写
        theme: theme.value,
        toolbarAlignment: toolbarAlignment.value,
        ...patch,
        version: 5,
        codeFont: sanitizeCodeFont(patch.codeFont ?? settings.value.codeFont)
      }
      settings.value = await ipcApiService.saveUiSettings(next)
      setLocale(settings.value.language)
      applyLoadedCodeFont(settings.value.codeFont)
      setSessionEntryVisible(settings.value.showSessionEntry)
      setAuthzEntryVisible(settings.value.showAuthzEntry)
      setPipelineEntryVisible(settings.value.showPipelineEntry)
      repeaterEntry.setAutoJumpAfterSend(settings.value.repeaterAutoJump)
      startupAnimationStore.configure(settings.value.startupAnimation)
      startupSoundStore.configure(settings.value.startupSound)
      applyTheme(settings.value.theme)
      applyToolbarAlignment(settings.value.toolbarAlignment)
      applySyntaxHighlight(settings.value.syntaxHighlight)
      applyMethodHighlight(settings.value.methodHighlight)
      applyStatusCodeHighlight(settings.value.statusCodeHighlight)
      applyTrafficMonitor(settings.value.trafficMonitor)
      applyNativeContextMenu(settings.value.nativeContextMenu)
      applyDatetimeSettings(settings.value.datetime)
      toast.success(t('settings.page.saved'))
      return true
    } catch (cause) {
      toast.error(t('settings.page.saveFailed', { message: messageOf(cause) }))
      return false
    } finally {
      saving.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return { settings, loading, saving, load, save }
}